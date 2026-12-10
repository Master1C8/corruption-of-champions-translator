    /// Reads eligible read-only text fields from the stage display list.
    pub fn vnrevival_text_snapshot(&mut self) -> Vec<(String, &'static str, String, Option<String>, bool, [f64; 5], bool, Option<[f64; 4]>)> {
        self.mutate_with_update_context(|context| {
            let mut output = Vec::new();
            let stage = DisplayObject::Stage(context.stage);
            let view = context.stage.view_matrix();
            let viewport = context.renderer.viewport_dimensions();
            let width = f64::from(viewport.width.max(1));
            let height = f64::from(viewport.height.max(1));
            Self::visit_vnrevival_text(stage, false, 0, &mut |id, kind, field| {
                let text = field.text().to_utf8_lossy().into_owned();
                if !text.trim().is_empty() {
                    let html = field.is_effectively_html()
                        .then(|| field.html_text().to_utf8_lossy().into_owned());
                    let bounds = view * field.world_bounds(crate::display_object::BoundsMode::Engine);
                    let size = field.new_text_format().size.unwrap_or(16.0);
                    let geometry = [
                        bounds.x_min.to_pixels() / width, bounds.y_min.to_pixels() / height,
                        bounds.width().to_pixels() / width, bounds.height().to_pixels() / height,
                        size * f64::from(view.d.abs()) / height,
                    ];
                    let occlusion = if kind == "tooltip" {
                        field.parent().and_then(|parent| parent.as_container()).and_then(|container| {
                            let background = container.iter_render_list().find(|child| {
                                child.visible() && child.name().is_some_and(|name| name.to_utf8_lossy() == "popUpBG")
                            })?;
                            let bounds = view * background.world_bounds(crate::display_object::BoundsMode::Engine);
                            Some([
                                bounds.x_min.to_pixels() / width, bounds.y_min.to_pixels() / height,
                                bounds.width().to_pixels() / width, bounds.height().to_pixels() / height,
                            ])
                        })
                    } else {
                        None
                    };
                    output.push((id, kind, text, html, field.is_device_font(), geometry,
                        field.vnrevival_text_hidden(), occlusion));
                }
            });
            output
        })
    }

    /// Hide only glyphs. The Flash field keeps its layout, background, and input behavior.
    pub fn vnrevival_text_presentation(&mut self, id: &str, expected: &str, hidden: bool) -> bool {
        self.mutate_with_update_context(|context| {
            let mut applied = false;
            let stage = DisplayObject::Stage(context.stage);
            Self::visit_vnrevival_text(stage, false, 0, &mut |field_id, _, field| {
                if field_id == id && field.text().to_utf8_lossy() == expected {
                    if field.vnrevival_text_hidden() != hidden {
                        field.vnrevival_set_text_hidden(hidden);
                        *context.needs_render = true;
                    }
                    applied = true;
                }
            });
            applied
        })
    }

    /// Updates a field only while its identity and source match the snapshot.
    pub fn vnrevival_text_write(
        &mut self, id: &str, expected: &str, expected_html: Option<&str>,
        replacement: &str, replacement_html: Option<&str>, device_font: bool,
    ) -> bool {
        use crate::string::WString;
        self.mutate_with_update_context(|context| {
            let mut applied = false;
            let stage = DisplayObject::Stage(context.stage);
            Self::visit_vnrevival_text(stage, false, 0, &mut |field_id, _, field| {
                if applied || field_id != id || field.text().to_utf8_lossy() != expected {
                    return;
                }
                if field.is_effectively_html() {
                    if expected_html.is_none_or(|html| field.html_text().to_utf8_lossy() != html) {
                        return;
                    }
                    if let Some(html) = replacement_html {
                        field.set_html_text(&WString::from_utf8(html), context);
                    } else {
                        return;
                    }
                } else {
                    field.set_text(&WString::from_utf8(replacement), context);
                }
                if field.is_device_font() != device_font {
                    field.set_is_device_font(context, device_font);
                }
                *context.needs_render = true;
                applied = true;
            });
            applied
        })
    }

    fn visit_vnrevival_text<'gc>(
        object: DisplayObject<'gc>,
        in_button: bool,
        depth: usize,
        visit: &mut impl FnMut(String, &'static str, EditText<'gc>),
    ) {
        if depth > 64 || !object.visible() {
            return;
        }
        let name = object.name().map(|name| name.to_utf8_lossy().to_ascii_lowercase())
            .unwrap_or_default();
        let in_button = in_button || name.contains("button");
        if let Some(field) = object.as_edit_text() {
            if !field.is_editable() && !field.is_password() {
                let kind = match name.as_str() {
                    "maintext" => Some("story"),
                    "mouseovertext" => Some("tooltip"),
                    "buttontext" | "buttonlabel" | "newgametext" | "datatext"
                    | "statstext" | "perkstext" | "appearancetext" | "leveltext2" => Some("control"),
                    "label" | "text" if in_button => Some("control"),
                    value if value.strip_prefix('b').and_then(|name| name.strip_suffix("text"))
                        .and_then(|index| index.parse::<u8>().ok()).is_some_and(|index| index <= 14) => Some("control"),
                    "hungertext" | "mentalstatstext" | "esteemtext" | "willtext" | "obeytext"
                    | "timetext" | "gemstext" | "combatstatstext" | "advancementtext"
                    | "corestatstext" | "xptext" | "leveltext" | "hptext" | "fatiguetext"
                    | "lusttext" | "cortext" | "sentext" | "libtext" | "intetext" | "spetext"
                    | "toutext" | "strtext" => Some("ui"),
                    _ => None,
                };
                if let Some(kind) = kind {
                    visit(format!("{:p}", object.as_ptr()), kind, field);
                }
            }
        } else if let Some(container) = object.as_container() {
            // Release the child-list borrow before invoking the possibly mutating visitor.
            let children: Vec<_> = container.iter_render_list().collect();
            for child in children {
                Self::visit_vnrevival_text(child, in_button, depth + 1, visit);
            }
        }
    }
