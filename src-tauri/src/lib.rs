#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    use tauri::Manager;

    let Some(win) = app.get_webview_window("main") else {
      return;
    };

    let _ = win.show();
    let _ = win.set_focus();
  }

  fn toggle_tray_panel<R: tauri::Runtime>(app: &tauri::AppHandle<R>, rect: tauri::Rect) {
    use tauri::{Manager, Position, Size};

    let Some(panel) = app.get_webview_window("tray_panel") else {
      return;
    };

    if panel.is_visible().ok() == Some(true) {
      let _ = panel.hide();
      return;
    }

    let size = panel.outer_size().ok();
    let panel_w = size.map(|s| s.width as f64).unwrap_or(360.0);

    // 尽量把面板对齐到 tray 图标下方，并做一个简单的左右边界约束（以主显示器为准）
    let monitor = app.primary_monitor().ok().flatten();
    let (screen_w, _screen_h) = monitor
      .as_ref()
      .map(|m| {
        let s = m.size();
        (s.width as f64, s.height as f64)
      })
      .unwrap_or((99999.0, 99999.0));

    let margin = 8.0;

    let (icon_x, icon_y) = match rect.position {
      Position::Physical(p) => (p.x as f64, p.y as f64),
      Position::Logical(p) => (p.x, p.y),
    };
    let (icon_w, icon_h) = match rect.size {
      Size::Physical(s) => (s.width as f64, s.height as f64),
      Size::Logical(s) => (s.width, s.height),
    };

    let mut x = icon_x + icon_w - panel_w;
    if x < margin {
      x = margin;
    }
    if x + panel_w > screen_w - margin {
      x = (screen_w - margin - panel_w).max(margin);
    }
    let y = icon_y + icon_h + 6.0;

    let _ = panel.set_position(Position::Physical(tauri::PhysicalPosition {
      x: x.round() as i32,
      y: y.round() as i32,
    }));
    let _ = panel.show();
    let _ = panel.set_focus();
  }

  tauri::Builder::default()
    .on_menu_event(|app, event| {
      if event.id() == "tray_toggle" {
        show_main_window(app);
      } else if event.id() == "tray_quit" {
        app.exit(0);
      }
    })
    .on_tray_icon_event(|app, event| {
      use tauri::tray::{MouseButton, MouseButtonState, TrayIconEvent};
      if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Down,
        rect,
        ..
      } = event
      {
        toggle_tray_panel(app, rect);
      }
    })
    .on_window_event(|window, event| {
      // 面板失焦自动收起
      if window.label() != "tray_panel" {
        return;
      }
      if let tauri::WindowEvent::Focused(false) = event {
        let _ = window.hide();
      }
    })
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // 绑定 tray 右键菜单（trayIcon 本体由 tauri.conf.json 的 app.trayIcon 自动创建）
      #[cfg(desktop)]
      {
        use tauri::Manager;
        use tauri::menu::{Menu, MenuItem};
        use tauri::webview::WebviewWindowBuilder;

        // 创建下拉面板窗口（create=false，所以需要手动 build）
        if app.get_webview_window("tray_panel").is_none() {
          if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == "tray_panel") {
            let panel = WebviewWindowBuilder::from_config(app.handle(), cfg)?.build()?;

            // 移除原生 Vibrancy，改用纯 CSS 控制不透明度，以确保内容清晰
            let _ = panel;
          }
        }

        let toggle = MenuItem::with_id(app, "tray_toggle", "打开主窗口", true, None::<&str>)?;
        let quit = MenuItem::with_id(app, "tray_quit", "退出", true, None::<&str>)?;
        let menu = Menu::with_items(app, &[&toggle, &quit])?;

        if let Some(tray) = app.tray_by_id("main") {
          tray.set_menu(Some(menu))?;
          // 确保左键不会弹菜单（我们用左键做 show/hide）
          tray.set_show_menu_on_left_click(false)?;
        }
      }

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
