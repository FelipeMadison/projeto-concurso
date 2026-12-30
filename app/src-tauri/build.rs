fn main() {
    for recurso in ["icons/icon.ico", "icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "tauri.conf.json"] {
        println!("cargo:rerun-if-changed={recurso}");
    }
    tauri_build::build()
}
