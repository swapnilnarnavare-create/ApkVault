// Discuss.TM v3.2 — desktop shell: native screen capture + global hotkeys.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    collections::VecDeque,
    io::Cursor,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::Duration,
};

use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage};
use tauri::{ipc::Response, AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use xcap::Monitor;

pub const VERSION: &str = "3.2";
const MAX_WIDTH: u32 = 2560; // keep screenshots light on memory and disk

/// Screenshots taken by the global hotkeys, waiting (in order) for the page to collect them.
struct Pending(Mutex<VecDeque<Vec<u8>>>);

static BUSY: AtomicBool = AtomicBool::new(false);

fn pick_monitor(x: i32, y: i32) -> Result<Monitor, String> {
    if let Ok(m) = Monitor::from_point(x, y) {
        return Ok(m);
    }
    let mut first = None;
    for m in Monitor::all().map_err(|e| e.to_string())? {
        if m.is_primary().unwrap_or(false) {
            return Ok(m);
        }
        if first.is_none() {
            first = Some(m);
        }
    }
    first.ok_or_else(|| "No monitor found".to_string())
}

fn encode(img: image::RgbaImage) -> Result<Vec<u8>, String> {
    let mut dynimg = DynamicImage::ImageRgba8(img);
    if dynimg.width() > MAX_WIDTH {
        let h = (dynimg.height() as f64 * MAX_WIDTH as f64 / dynimg.width() as f64).round() as u32;
        dynimg = dynimg.resize_exact(MAX_WIDTH, h.max(1), FilterType::Triangle);
    }
    let rgb = dynimg.to_rgb8();
    let mut buf = Cursor::new(Vec::with_capacity(1 << 20));
    let enc = JpegEncoder::new_with_quality(&mut buf, 88);
    rgb.write_with_encoder(enc).map_err(|e| e.to_string())?;
    Ok(buf.into_inner())
}

/// Capture the monitor at `at` (or under the window), hiding our window first if asked.
fn capture_now(win: &WebviewWindow, hide: bool, at: Option<(i32, i32)>) -> Result<Vec<u8>, String> {
    let (cx, cy) = match at {
        Some(p) => p,
        None => {
            let p = win.outer_position().map_err(|e| e.to_string())?;
            let s = win.outer_size().map_err(|e| e.to_string())?;
            (p.x + s.width as i32 / 2, p.y + s.height as i32 / 2)
        }
    };
    let visible = win.is_visible().unwrap_or(false) && !win.is_minimized().unwrap_or(false);
    let must_hide = hide && visible;
    if must_hide {
        let _ = win.hide();
        thread::sleep(Duration::from_millis(300));
    }
    let shot = pick_monitor(cx, cy).and_then(|m| m.capture_image().map_err(|e| e.to_string()));
    if must_hide {
        let _ = win.show();
        let _ = win.set_focus();
    }
    encode(shot?)
}

#[tauri::command]
async fn capture_screen(window: WebviewWindow) -> Result<Response, String> {
    let w = window.clone();
    let bytes = tauri::async_runtime::spawn_blocking(move || capture_now(&w, true, None))
        .await
        .map_err(|e| e.to_string())??;
    Ok(Response::new(bytes))
}

#[tauri::command]
fn take_pending(state: tauri::State<'_, Pending>) -> Response {
    let bytes = state.0.lock().ok().and_then(|mut q| q.pop_front()).unwrap_or_default();
    Response::new(bytes)
}

/// Save an exported file (PowerPoint / PNG) to Downloads\Discuss.TM and show it in Explorer.
#[tauri::command]
async fn save_file(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("No file data".into());
    };
    let raw = request
        .headers()
        .get("x-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("Discuss.TM export");
    let name: String = raw
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || " ._-()".contains(c) { c } else { '_' })
        .collect();
    let name = if name.trim().is_empty() { "Discuss.TM export".to_string() } else { name };
    let dir = app.path().download_dir().map_err(|e| e.to_string())?.join("Discuss.TM");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (name.clone(), String::new()),
    };
    let mut path = dir.join(&name);
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{stem} ({n}){ext}"));
        n += 1;
    }
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = std::process::Command::new("explorer")
            .raw_arg(format!("/select,\"{}\"", path.display()))
            .spawn();
    }
    Ok(path.display().to_string())
}

/// `append = false`: new board, bring the app to front.
/// `append = true`: add below the last snapshot and stay in the background (meeting mode).
fn hotkey_capture(app: AppHandle, append: bool) {
    if BUSY.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(move || {
        let Some(win) = app.get_webview_window("main") else {
            BUSY.store(false, Ordering::SeqCst);
            return;
        };
        let focused = win.is_focused().unwrap_or(false);
        let at = win.cursor_position().ok().map(|p| (p.x as i32, p.y as i32));
        match capture_now(&win, focused, at) {
            Ok(bytes) => {
                if let Ok(mut q) = app.state::<Pending>().0.lock() {
                    q.push_back(bytes);
                }
                if !append {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }
                let _ = app.emit(if append { "screen-appended" } else { "screen-captured" }, ());
            }
            Err(e) => {
                let _ = app.emit("capture-failed", e);
            }
        }
        BUSY.store(false, Ordering::SeqCst);
    });
}

fn main() {
    let new_board = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyD);
    let snap_below = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyS);
    tauri::Builder::default()
        .manage(Pending(Mutex::new(VecDeque::new())))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, sc, ev| {
                    if ev.state != ShortcutState::Pressed {
                        return;
                    }
                    if sc == &new_board {
                        hotkey_capture(app.clone(), false);
                    } else if sc == &snap_below {
                        hotkey_capture(app.clone(), true);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            // If another program already owns a shortcut, the app still runs without it.
            let _ = app.global_shortcut().register(new_board);
            let _ = app.global_shortcut().register(snap_below);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![capture_screen, take_pending, save_file])
        .run(tauri::generate_context!())
        .expect("error while running Discuss.TM");
}
