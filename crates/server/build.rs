fn main() {
    println!("cargo::rerun-if-changed=migrations"); // they are read when compiling
}
