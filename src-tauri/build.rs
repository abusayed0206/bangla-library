fn main() {
    println!("cargo:rerun-if-env-changed=BANGLA_STORE");
    tauri_build::build()
}
