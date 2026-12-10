// Included by Ruffle's web frontend. The local shell is the only caller.
use super::*;
use serde::Deserialize;

#[derive(Serialize)]
struct Field {
    id: String,
    kind: &'static str,
    text: String,
    html: Option<String>,
    device_font: bool,
    geometry: [f64; 5],
    hidden: bool,
    occlusion: Option<[f64; 4]>,
}

#[derive(Deserialize)]
struct Write {
    id: String,
    expected: String,
    expected_html: Option<String>,
    replacement: String,
    replacement_html: Option<String>,
    device_font: bool,
}

pub(super) fn call(handle: &RuffleHandle, name: &str, args: &[JsValue]) -> Option<JsValue> {
    match name {
        "vnrevivalTextSnapshot" => Some(
            handle.with_core_mut(|core| {
                let fields: Vec<_> = core.vnrevival_text_snapshot().into_iter()
                    .map(|(id, kind, text, html, device_font, geometry, hidden, occlusion)| Field {
                        id, kind, text, html, device_font, geometry, hidden, occlusion
                    }).collect();
                serde_wasm_bindgen::to_value(&fields)
                    .unwrap_or(JsValue::UNDEFINED)
            }).unwrap_or(JsValue::UNDEFINED)
        ),
        "vnrevivalTextPresentation" => {
            let id = args.first().and_then(JsValue::as_string);
            let expected = args.get(1).and_then(JsValue::as_string);
            let hidden = args.get(2).and_then(JsValue::as_bool);
            let applied = match (id, expected, hidden) {
                (Some(id), Some(expected), Some(hidden)) => handle.with_core_mut(|core| {
                    core.vnrevival_text_presentation(&id, &expected, hidden)
                }).unwrap_or(false),
                _ => false,
            };
            Some(JsValue::from_bool(applied))
        }
        "vnrevivalTextWrite" => {
            let write = args.first().cloned().and_then(|value| {
                serde_wasm_bindgen::from_value::<Write>(value).ok()
            });
            let applied = write.is_some_and(|write| {
                handle.with_core_mut(|core| {
                    core.vnrevival_text_write(
                        &write.id, &write.expected, write.expected_html.as_deref(),
                        &write.replacement, write.replacement_html.as_deref(), write.device_font,
                    )
                }).unwrap_or(false)
            });
            Some(JsValue::from_bool(applied))
        }
        _ => None,
    }
}
