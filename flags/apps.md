# Desktop & mobile

51 flags, 7 of them on for everyone signed out. *Signed out* is the value Figma gives everyone who isn't signed in; signed in, an account may get another.

| Flag | Title | What it does | Signed out |
| --- | --- | --- | --- |
| <a id="ce_ipad_canvas_context_menu_fix"></a>`ce_ipad_canvas_context_menu_fix` | IPad canvas context menu fix | Stops a right-click on the canvas from passing through once it has been handled, fixing the context menu on iPad *(likely)* | Off |
| <a id="code_app_web_contents_preview"></a>`code_app_web_contents_preview` | Native code app preview | Shows code app previews in a native browser view in the desktop app, with navigation controls *(likely)* | Off |
| <a id="desktop_agent_debug"></a>`desktop_agent_debug` | Desktop agent debugging | Turns on debugging tools for the AI agent in the desktop app *(guessed from its name)* | Off |
| <a id="desktop_agent_locald"></a>`desktop_agent_locald` | Local worker in the desktop app | Lets Figma Make set up a worker that runs locally through the desktop app *(likely)* | Off |
| <a id="desktop_allow_outdated_version"></a>`desktop_allow_outdated_version` | Allow outdated desktop app | Lets an outdated version of the desktop app keep working instead of showing the unsupported version dialog *(likely)* | Off |
| <a id="desktop_canvas_draw_element"></a>`desktop_canvas_draw_element` | Canvas draw element in the desktop app | Uses a different element to draw the canvas in the desktop app *(guessed from its name)* | Off |
| <a id="desktop_comment_notification_replies"></a>`desktop_comment_notification_replies` | Reply from comment notifications | Lets you reply to comments from desktop app notifications *(guessed from its name)* | Off |
| <a id="desktop_eyedropper_disable_pre_tahoe"></a>`desktop_eyedropper_disable_pre_tahoe` | Turn off eyedropper before macOS Tahoe | Turns off the desktop app's own eyedropper on macOS versions older than Tahoe *(guessed from its name)* | Off |
| <a id="desktop_fcm_notifications"></a>`desktop_fcm_notifications` | Push notifications in the desktop app | Registers the desktop app for push notifications through Firebase Cloud Messaging | Off |
| <a id="desktop_floating_active_tab"></a>`desktop_floating_active_tab` | Floating active tab | Shows the active tab in the desktop app's tab bar as floating above the others *(guessed from its name)* | Off |
| <a id="desktop_interstitial_animation"></a>`desktop_interstitial_animation` | Animated open-in-app page | Shows an animation on the page that opens a link in the Figma desktop app | Off |
| <a id="desktop_interstitial_auto_close"></a>`desktop_interstitial_auto_close` | Auto-close open-in-app tab | Closes the browser tab 10 seconds after opening a link in the Figma desktop app, unless you choose to keep it | Off |
| <a id="desktop_local_ai_subject_detection_ff"></a>`desktop_local_ai_subject_detection_ff` | Local AI subject detection | Detects the subject of images with AI running locally in the desktop app *(guessed from its name)* | Off |
| <a id="desktop_local_connectors"></a>`desktop_local_connectors` | Local connectors in the desktop app | Lets the desktop app connect AI features to connectors running on your computer *(guessed from its name)* | Off |
| <a id="desktop_native_notification_actions"></a>`desktop_native_notification_actions` | Actions in desktop notifications | Adds action buttons to the desktop app's system notifications *(guessed from its name)* | Off |
| <a id="desktop_ntp_agent_search"></a>`desktop_ntp_agent_search` | Agent search on the new tab page | Adds an option to send a search to the AI agent from the desktop app's new tab page *(likely)* | Off |
| <a id="desktop_ntp_open_url_search_row"></a>`desktop_ntp_open_url_search_row` | Open URLs from new tab search | Adds a row to open a pasted link from the search on the desktop app's new tab page *(likely)* | Off |
| <a id="desktop_periodic_tab_discarding_check"></a>`desktop_periodic_tab_discarding_check` | Periodic tab discarding check | Checks periodically whether background tabs in the desktop app should be discarded to free memory *(guessed from its name)* | Off |
| <a id="desktop_react_createroot"></a>`desktop_react_createroot` | React createRoot in the desktop app | Has the desktop app render its own interface with React's newer createRoot API, from app version 126.10.0 *(likely)* | Off |
| <a id="desktop_show_connection_test"></a>`desktop_show_connection_test` | Desktop connection test | Passes a setting to the desktop app that shows a connection test, likely to check the app's network connection to Figma *(guessed from its name)* | Off |
| <a id="desktop_skip_loading_screen"></a>`desktop_skip_loading_screen` | Skip desktop loading screen | Tells the desktop app to skip its loading screen when opening files *(guessed from its name)* | Off |
| <a id="desktop_tab_bar_task_status_indicators"></a>`desktop_tab_bar_task_status_indicators` | Task status in desktop tabs | Shows in the desktop app's tab bar whether a background task in a tab, such as an AI generation, is running, done or failed *(likely)* | Off |
| <a id="desktop_tab_groups_ff"></a>`desktop_tab_groups_ff` | Desktop tab groups | Lets the desktop app group its tabs, from app version 126.5.0 *(guessed from its name)* | Off |
| <a id="desktop_tab_hover_memory_info"></a>`desktop_tab_hover_memory_info` | Tab memory use on hover | Has the desktop app check each tab's memory use every minute so it can show it when you hover over a tab *(likely)* | Off |
| <a id="desktop_use_agent"></a>`desktop_use_agent` | Local fonts through the font agent | Has the desktop app load local fonts through Figma's font agent service instead of reading them itself, falling back if the agent fails | Off |
| <a id="desktop_use_local_execution"></a>`desktop_use_local_execution` | Local execution in the desktop app | Lets the desktop app run some work locally on your computer instead of on Figma's servers *(guessed from its name)* | On |
| <a id="desktop_viewer_preload_auto_refresh_daily"></a>`desktop_viewer_preload_auto_refresh_daily` | Daily refresh of preloaded viewer | Has the desktop app reload its preloaded file viewer once a day so it stays up to date *(guessed from its name)* | Off |
| <a id="enable_agora_transcriptions"></a>`enable_agora_transcriptions` | Transcriptions for calls | Turns on transcriptions for audio calls in the desktop app, from app version 126.5.4 *(guessed from its name)* | Off |
| <a id="figjam_ipad_compressed_textures"></a>`figjam_ipad_compressed_textures` | Compressed textures on iPad | Uses compressed image textures in the iPad app and asks Figma to generate them when a file opens | On |
| <a id="make_local_enable_proxy_discovery"></a>`make_local_enable_proxy_discovery` | Proxy discovery for local Make | Lets Figma Make with local code in the desktop app discover system proxy settings *(guessed from its name)* | Off |
| <a id="mirror_code_layer_preview"></a>`mirror_code_layer_preview` | Code layer previews in mirroring | Sends the code layer's repository details or Make embed link when you mirror a frame to the mobile app, so it can show a live preview *(likely)* | Off |
| <a id="mobile_android_jitter_fix"></a>`mobile_android_jitter_fix` | Android touch jitter fix | Smooths touch input when dragging, panning and zooming in the Android app to stop the canvas from jittering | Off |
| <a id="mobile_canvas_cursors"></a>`mobile_canvas_cursors` | Mobile viewers' cursors on the canvas | Shows the cursors and avatars of people viewing a file in the mobile app to others on the canvas | Off |
| <a id="mobile_canvas_navigation"></a>`mobile_canvas_navigation` | Canvas navigation in the mobile app | Improves moving around the canvas in the mobile app, including sharper rendering in the Android viewer *(likely)* | On |
| <a id="mobile_canvas_navigation_figjam"></a>`mobile_canvas_navigation_figjam` | FigJam canvas navigation on mobile | Improves moving around FigJam boards in the mobile app *(guessed from its name)* | Off |
| <a id="mobile_document_snapshot_cache"></a>`mobile_document_snapshot_cache` | Mobile document snapshot cache | Caches snapshots of files in the mobile app so they open faster *(guessed from its name)* | Off |
| <a id="mobile_download_comment_sidebar"></a>`mobile_download_comment_sidebar` | Download prompt in mobile comments | Prompts people to download the mobile app from the comments sidebar on mobile web *(guessed from its name)* | Off |
| <a id="mobile_download_modal_prompts"></a>`mobile_download_modal_prompts` | Mobile app download prompts | Shows dialogs prompting people on mobile web to download the mobile app *(guessed from its name)* | Off |
| <a id="mobile_download_proto_sidebar"></a>`mobile_download_proto_sidebar` | Download prompt in mobile prototypes | Prompts people to download the mobile app from the prototype sidebar on mobile web *(guessed from its name)* | Off |
| <a id="mobile_figmake_file_notif"></a>`mobile_figmake_file_notif` | Figma Make file notifications on mobile | Sends mobile notifications about Figma Make files *(guessed from its name)* | On |
| <a id="mobile_fspc_support"></a>`mobile_fspc_support` | Specs support in the mobile app | Adds support for a newer file type to the mobile app *(guessed from its name)* | Off |
| <a id="mobile_gallery_code_layers"></a>`mobile_gallery_code_layers` | Code layers in mobile gallery | Shows code layers in the mobile app's gallery view *(guessed from its name)* | Off |
| <a id="mobile_gallery_mode"></a>`mobile_gallery_mode` | Gallery mode in the mobile app | Adds a gallery mode for browsing frames in the mobile app *(guessed from its name)* | Off |
| <a id="mobile_gallery_performance"></a>`mobile_gallery_performance` | Mobile gallery performance | Speeds up the gallery view in the mobile app *(guessed from its name)* | Off |
| <a id="mobile_invite_figmake_file_notif"></a>`mobile_invite_figmake_file_notif` | Figma Make invite notifications on mobile | Sends mobile notifications when you're invited to a Figma Make file *(guessed from its name)* | Off |
| <a id="mobile_make_dismount_perf_enhancements"></a>`mobile_make_dismount_perf_enhancements` | Faster closing of Make on mobile | Speeds up closing Figma Make views in the mobile app *(guessed from its name)* | On |
| <a id="mobile_make_skip_tex_upload_in_fullscreen"></a>`mobile_make_skip_tex_upload_in_fullscreen` | Skip texture uploads for Make on mobile | Skips uploading canvas textures while Figma Make is fullscreen in the mobile app, to save work *(guessed from its name)* | On |
| <a id="mobile_make_web_enabled"></a>`mobile_make_web_enabled` | Figma Make in the mobile app | Lets the mobile app open Figma Make files with their web view, chat and preview *(likely)* | On |
| <a id="mobile_remember_canvas_state"></a>`mobile_remember_canvas_state` | Remember canvas position on mobile | Remembers where you were on the canvas when you reopen a file in the mobile app *(guessed from its name)* | Off |
| <a id="mobile_video_playback"></a>`mobile_video_playback` | Video playback in the mobile app | Plays videos in files in the mobile app *(guessed from its name)* | Off |
| <a id="pwa_install_non_chromeos"></a>`pwa_install_non_chromeos` | Web app install outside ChromeOS | Offers installing Figma as a web app on systems other than ChromeOS *(guessed from its name)* | Off |
