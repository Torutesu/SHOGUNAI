//! Audio capture and transcription module.
//!
//! Provides system audio + microphone capture via CoreAudio,
//! meeting auto-detection (Zoom/Meet/Teams), and local transcription
//! via Whisper.cpp (Apple Silicon optimized).
//!
//! NOTE: This module provides the structure and detection logic.
//! Full Whisper.cpp integration requires the whisper-rs crate and
//! a downloaded model file (~500MB for base.en).

use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// Known meeting app bundle identifiers
const MEETING_APPS: &[&str] = &[
    "us.zoom.xos",           // Zoom
    "com.google.Chrome",     // Google Meet (via Chrome)
    "com.microsoft.teams",   // Microsoft Teams
    "com.microsoft.teams2",  // Teams v2
    "com.cisco.webexmeetingsapp", // Webex
];

/// Known meeting window title patterns
const MEETING_TITLE_PATTERNS: &[&str] = &[
    "Zoom Meeting",
    "Google Meet",
    "Microsoft Teams",
    "Webex Meeting",
    "meeting",
    "ミーティング",
];

pub struct AudioEngine {
    recording: Arc<AtomicBool>,
    meeting_detected: Arc<AtomicBool>,
}

impl AudioEngine {
    pub fn new() -> Self {
        Self {
            recording: Arc::new(AtomicBool::new(false)),
            meeting_detected: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn is_recording(&self) -> bool {
        self.recording.load(Ordering::Relaxed)
    }

    pub fn is_meeting_detected(&self) -> bool {
        self.meeting_detected.load(Ordering::Relaxed)
    }

    /// Start monitoring for meeting apps. When detected, auto-start recording.
    pub fn start_meeting_monitor(&self) {
        let meeting_detected = self.meeting_detected.clone();
        let recording = self.recording.clone();

        std::thread::spawn(move || {
            log::info!("Meeting monitor started");
            loop {
                let is_meeting = check_meeting_active();
                let was_meeting = meeting_detected.load(Ordering::Relaxed);

                if is_meeting && !was_meeting {
                    log::info!("Meeting detected — starting audio capture");
                    meeting_detected.store(true, Ordering::Relaxed);
                    recording.store(true, Ordering::Relaxed);
                    // In full implementation: start CoreAudio capture here
                    start_audio_capture();
                } else if !is_meeting && was_meeting {
                    log::info!("Meeting ended — stopping audio capture");
                    meeting_detected.store(false, Ordering::Relaxed);
                    recording.store(false, Ordering::Relaxed);
                    // In full implementation: stop capture, run transcription
                    stop_audio_capture();
                }

                std::thread::sleep(Duration::from_secs(5));
            }
        });
    }

    /// Manually start recording (for Meeting Notes UI)
    pub fn start_recording(&self) -> Result<(), String> {
        if self.recording.load(Ordering::Relaxed) {
            return Err("Already recording".into());
        }
        self.recording.store(true, Ordering::Relaxed);
        start_audio_capture();
        Ok(())
    }

    /// Manually stop recording and return transcript
    pub fn stop_recording(&self) -> Result<AudioTranscript, String> {
        if !self.recording.load(Ordering::Relaxed) {
            return Err("Not recording".into());
        }
        self.recording.store(false, Ordering::Relaxed);
        let audio_path = stop_audio_capture();

        // Transcribe
        match transcribe_audio(&audio_path) {
            Some(transcript) => Ok(transcript),
            None => Err("Transcription failed. Ensure Whisper model is downloaded.".into()),
        }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct AudioTranscript {
    pub text: String,
    pub segments: Vec<TranscriptSegment>,
    pub duration_seconds: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct TranscriptSegment {
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub speaker: Option<String>,
}

/// Check if any meeting app is currently active with audio
fn check_meeting_active() -> bool {
    // Check running processes for meeting apps
    let output = Command::new("osascript")
        .args([
            "-e",
            r#"
            tell application "System Events"
                set appList to name of every application process whose background only is false
            end tell
            return appList as text
            "#,
        ])
        .output();

    if let Ok(out) = output {
        let apps = String::from_utf8_lossy(&out.stdout).to_lowercase();
        for pattern in MEETING_TITLE_PATTERNS {
            if apps.contains(&pattern.to_lowercase()) {
                return true;
            }
        }
        // Also check by bundle ID via running processes
        if apps.contains("zoom") || apps.contains("teams") || apps.contains("webex") {
            return true;
        }
    }

    false
}

/// Start audio capture via macOS screencapture (system audio + mic)
fn start_audio_capture() -> String {
    let tmp_path = std::env::temp_dir()
        .join(format!("shogun_audio_{}.m4a", uuid::Uuid::new_v4()));
    let tmp_str = tmp_path.to_string_lossy().to_string();

    // Use macOS screencapture for audio (available on macOS 13+)
    // In full implementation, use CoreAudio directly for lower latency
    let _ = Command::new("screencapture")
        .args(["-v", "-V", "0", "-k", &tmp_str])
        .spawn();

    log::debug!("Audio capture started: {}", tmp_str);
    tmp_str
}

/// Stop audio capture and return the file path
fn stop_audio_capture() -> String {
    // Send SIGINT to screencapture to stop recording gracefully
    let _ = Command::new("pkill")
        .args(["-INT", "screencapture"])
        .output();

    // Find the most recent audio file
    let tmp_dir = std::env::temp_dir();
    let mut latest: Option<(std::time::SystemTime, String)> = None;

    if let Ok(entries) = std::fs::read_dir(&tmp_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("shogun_audio_") && name.ends_with(".m4a") {
                if let Ok(meta) = entry.metadata() {
                    if let Ok(modified) = meta.modified() {
                        if latest.as_ref().map_or(true, |(t, _)| modified > *t) {
                            latest = Some((modified, entry.path().to_string_lossy().to_string()));
                        }
                    }
                }
            }
        }
    }

    latest.map(|(_, p)| p).unwrap_or_default()
}

/// Transcribe audio using Whisper via command-line
/// Requires: whisper.cpp compiled and in PATH, or use Swift Speech framework as fallback
fn transcribe_audio(audio_path: &str) -> Option<AudioTranscript> {
    if audio_path.is_empty() || !std::path::Path::new(audio_path).exists() {
        return None;
    }

    // Try whisper.cpp first (if installed)
    let whisper_result = Command::new("whisper-cpp")
        .args([
            "--model", "base.en",
            "--output-json",
            "--file", audio_path,
        ])
        .output();

    if let Ok(out) = whisper_result {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout).to_string();
            return Some(AudioTranscript {
                text: text.clone(),
                segments: vec![TranscriptSegment {
                    start: 0.0,
                    end: 0.0,
                    text,
                    speaker: None,
                }],
                duration_seconds: 0.0,
            });
        }
    }

    // Fallback: Apple Speech framework via osascript
    let swift_result = Command::new("swift")
        .args(["-e", &format!(
            r#"
import Foundation
import Speech

let url = URL(fileURLWithPath: "{}")
let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))!
let request = SFSpeechURLRecognitionRequest(url: url)
let semaphore = DispatchSemaphore(value: 0)
var resultText = ""

recognizer.recognitionTask(with: request) {{ result, error in
    if let result = result, result.isFinal {{
        resultText = result.bestTranscription.formattedString
        semaphore.signal()
    }} else if error != nil {{
        semaphore.signal()
    }}
}}

_ = semaphore.wait(timeout: .now() + 120)
print(resultText)
"#,
            audio_path
        )])
        .output();

    if let Ok(out) = swift_result {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !text.is_empty() {
                return Some(AudioTranscript {
                    text: text.clone(),
                    segments: vec![TranscriptSegment {
                        start: 0.0,
                        end: 0.0,
                        text,
                        speaker: None,
                    }],
                    duration_seconds: 0.0,
                });
            }
        }
    }

    // Clean up temp file
    let _ = std::fs::remove_file(audio_path);

    None
}
