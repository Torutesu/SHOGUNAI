use core_foundation::base::TCFType;
use core_foundation::string::CFString;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

#[derive(Debug)]
pub struct WindowInfo {
    pub app_name: String,
    pub window_title: String,
    pub content: String,
}

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXUIElementCreateSystemWide() -> *mut c_void;
    fn AXUIElementCopyAttributeValue(
        element: *mut c_void,
        attribute: *const c_void,
        value: *mut *mut c_void,
    ) -> i32;
    fn AXIsProcessTrusted() -> bool;
    fn CFRelease(cf: *const c_void);
    fn CFGetTypeID(cf: *const c_void) -> u64;
    fn CFStringGetTypeID() -> u64;
    fn CFArrayGetTypeID() -> u64;
}

const AX_ERROR_SUCCESS: i32 = 0;

unsafe fn ax_copy_attribute(element: *mut c_void, attr: &str) -> Option<*mut c_void> {
    if element.is_null() {
        return None;
    }
    let attr_cf = CFString::new(attr);
    let mut value: *mut c_void = std::ptr::null_mut();
    let result = AXUIElementCopyAttributeValue(
        element,
        attr_cf.as_concrete_TypeRef() as *const c_void,
        &mut value,
    );
    if result == AX_ERROR_SUCCESS && !value.is_null() {
        Some(value)
    } else {
        None
    }
}

unsafe fn cf_to_string(value: *mut c_void) -> Option<String> {
    if value.is_null() {
        return None;
    }
    if CFGetTypeID(value as *const c_void) != CFStringGetTypeID() {
        return None;
    }
    let cf_str = CFString::wrap_under_get_rule(value as *const _);
    Some(cf_str.to_string())
}

unsafe fn ax_get_string(element: *mut c_void, attr: &str) -> Option<String> {
    let value = ax_copy_attribute(element, attr)?;
    let result = cf_to_string(value);
    CFRelease(value as *const c_void);
    result
}

/// Collect text by walking the AX tree with time budget and depth limit.
/// Stops early if time budget exceeded.
unsafe fn collect_text(
    element: *mut c_void,
    texts: &mut Vec<String>,
    depth: u32,
    deadline: &Instant,
) {
    // Safety: stop if too deep, too many texts, or out of time
    if depth > 8 || texts.len() > 200 || element.is_null() || Instant::now() > *deadline {
        return;
    }

    // Extract text from this element
    for attr in &["AXValue", "AXTitle"] {
        if let Some(val) = ax_get_string(element, attr) {
            let trimmed = val.trim();
            if !trimmed.is_empty() && trimmed.len() < 10000 {
                texts.push(trimmed.to_string());
            }
        }
    }

    // Get children array
    let children_val = match ax_copy_attribute(element, "AXChildren") {
        Some(v) => v,
        None => return,
    };

    // Verify it's actually a CFArray
    if CFGetTypeID(children_val as *const c_void) != CFArrayGetTypeID() {
        CFRelease(children_val as *const c_void);
        return;
    }

    let arr = children_val as *const core_foundation::array::__CFArray;
    let count = core_foundation::array::CFArrayGetCount(arr);
    let count = count.min(100); // Safety cap per level

    for i in 0..count {
        if texts.len() > 200 || Instant::now() > *deadline {
            break;
        }
        let child = core_foundation::array::CFArrayGetValueAtIndex(arr, i) as *mut c_void;
        if !child.is_null() {
            collect_text(child, texts, depth + 1, deadline);
        }
    }

    CFRelease(children_val as *const c_void);
}

pub fn is_accessibility_trusted() -> bool {
    unsafe { AXIsProcessTrusted() }
}

pub fn get_focused_window_info() -> Option<WindowInfo> {
    // Run in a dedicated thread with timeout
    let done = Arc::new(AtomicBool::new(false));
    let done_clone = done.clone();

    let handle = std::thread::Builder::new()
        .name("ax-capture".into())
        .stack_size(8 * 1024 * 1024)
        .spawn(move || {
            let result = unsafe { get_focused_window_info_inner() };
            done_clone.store(true, Ordering::Relaxed);
            result
        });

    let handle = match handle {
        Ok(h) => h,
        Err(e) => {
            log::error!("Failed to spawn AX thread: {}", e);
            return None;
        }
    };

    // Wait up to 3 seconds
    let start = Instant::now();
    while !done.load(Ordering::Relaxed) {
        if start.elapsed() > Duration::from_secs(3) {
            log::warn!("AX capture timed out — skipping");
            return None;
        }
        std::thread::sleep(Duration::from_millis(10));
    }

    match handle.join() {
        Ok(result) => result,
        Err(_) => {
            log::error!("AX capture thread panicked");
            None
        }
    }
}

unsafe fn get_focused_window_info_inner() -> Option<WindowInfo> {
    let system_wide = AXUIElementCreateSystemWide();
    if system_wide.is_null() {
        return None;
    }

    let focused_app = match ax_copy_attribute(system_wide, "AXFocusedApplication") {
        Some(app) => app,
        None => {
            CFRelease(system_wide as *const c_void);
            return None;
        }
    };

    let app_name = ax_get_string(focused_app, "AXTitle").unwrap_or_default();

    let focused_window = ax_copy_attribute(focused_app, "AXFocusedWindow");

    let window_title = match &focused_window {
        Some(w) => ax_get_string(*w, "AXTitle").unwrap_or_default(),
        None => String::new(),
    };

    // Collect text with 2 second time budget
    let mut texts = Vec::new();
    let deadline = Instant::now() + Duration::from_secs(2);

    if let Some(window) = focused_window {
        collect_text(window, &mut texts, 0, &deadline);
        CFRelease(window as *const c_void);
    }

    CFRelease(focused_app as *const c_void);
    CFRelease(system_wide as *const c_void);

    // Deduplicate consecutive identical texts
    texts.dedup();

    let content = texts.join("\n");
    if app_name.is_empty() && content.is_empty() {
        return None;
    }

    Some(WindowInfo {
        app_name,
        window_title,
        content,
    })
}
