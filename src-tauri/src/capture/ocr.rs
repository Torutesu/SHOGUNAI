use std::process::Command;

/// Captures a screenshot of the main display and runs OCR via Apple's Vision framework.
/// Uses a helper script via `osascript` to perform VNRecognizeTextRequest.
pub fn capture_screen_ocr() -> Option<String> {
    // Use a unique temp file to prevent race conditions with concurrent calls
    let tmp_path = std::env::temp_dir().join(format!(
        "shogun_ocr_{}.png",
        uuid::Uuid::new_v4()
    ));
    let tmp_str = tmp_path.to_str()?;

    let screenshot_result = Command::new("screencapture")
        .args(["-x", "-C", "-t", "png", tmp_str])
        .output();

    if screenshot_result.is_err() || !tmp_path.exists() {
        log::debug!("Screenshot capture failed");
        return None;
    }

    let text = run_vision_ocr(tmp_str);

    // Clean up temp file — log if removal fails
    if let Err(e) = std::fs::remove_file(&tmp_path) {
        log::warn!("Failed to clean up OCR temp file {:?}: {}", tmp_path, e);
    }

    text
}

/// Runs Apple Vision.framework OCR on an image file using a Swift script via osascript.
/// This leverages the on-device ML model — no cloud dependency.
fn run_vision_ocr(image_path: &str) -> Option<String> {
    // Use swift to call Vision framework directly
    let swift_code = format!(
        r#"
import Foundation
import Vision
import AppKit

let url = URL(fileURLWithPath: "{}")
guard let image = NSImage(contentsOf: url),
      let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {{
    exit(1)
}}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
try? handler.perform([request])

guard let observations = request.results else {{ exit(1) }}

for observation in observations {{
    if let candidate = observation.topCandidates(1).first {{
        print(candidate.string)
    }}
}}
"#,
        image_path
    );

    let output = Command::new("swift")
        .args(["-e", &swift_code])
        .output()
        .ok()?;

    if !output.status.success() {
        log::debug!(
            "Vision OCR failed: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        return None;
    }

    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if text.is_empty() {
        None
    } else {
        log::debug!("Vision OCR captured {} chars", text.len());
        Some(text)
    }
}

/// Check if Screen Recording permission is granted by attempting a screenshot
pub fn has_screen_recording_permission() -> bool {
    let tmp_path = std::env::temp_dir().join(format!(
        "shogun_perm_{}.png",
        std::process::id()
    ));
    let tmp_str = match tmp_path.to_str() {
        Some(s) => s.to_string(),
        None => return false,
    };

    let result = Command::new("screencapture")
        .args(["-x", "-C", "-t", "png", &tmp_str])
        .output();

    let has_perm = match result {
        Ok(output) => output.status.success() && tmp_path.exists(),
        Err(_) => false,
    };

    if let Err(e) = std::fs::remove_file(&tmp_path) {
        log::debug!("Failed to clean up perm check file: {}", e);
    }
    has_perm
}
