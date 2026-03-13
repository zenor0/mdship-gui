use std::path::{Path, PathBuf};

pub fn detect_binaries(managed_candidates: &[PathBuf]) -> Vec<String> {
    let mut candidates: Vec<String> = Vec::new();

    for candidate in managed_candidates {
        if candidate.is_file() {
            push_unique_candidate(&mut candidates, candidate.display().to_string());
        }
    }

    if let Ok(value) = std::env::var("MDSHIP_BIN") {
        let trimmed = value.trim();
        if !trimmed.is_empty() {
            push_unique_candidate(&mut candidates, trimmed.to_string());
        }
    }

    for candidate in default_binary_candidates() {
        if candidate.is_file() {
            push_unique_candidate(&mut candidates, candidate.display().to_string());
        }
    }

    push_unique_candidate(&mut candidates, "mdship".to_string());
    candidates
}

pub fn resolve_binary_path(configured: Option<&str>, managed_candidate: Option<&Path>) -> PathBuf {
    if let Some(value) = configured.map(str::trim).filter(|value| !value.is_empty()) {
        return PathBuf::from(value);
    }

    if let Some(value) = managed_candidate.filter(|candidate| candidate.is_file()) {
        return value.to_path_buf();
    }

    for candidate in default_binary_candidates() {
        if candidate.is_file() {
            return candidate;
        }
    }

    PathBuf::from("mdship")
}

fn default_binary_candidates() -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    let mut search_roots = Vec::new();

    if let Ok(current_dir) = std::env::current_dir() {
        collect_ancestor_roots(&mut search_roots, current_dir, 4);
    }

    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(exe_dir) = current_exe.parent() {
            collect_ancestor_roots(&mut search_roots, exe_dir.to_path_buf(), 4);
        }
    }

    if let Some(manifest_dir) = option_env!("CARGO_MANIFEST_DIR") {
        collect_ancestor_roots(&mut search_roots, PathBuf::from(manifest_dir), 4);
    }

    for root in &search_roots {
        push_workspace_binary_candidates(&mut candidates, root);
    }

    push_path_env_candidates(&mut candidates);
    candidates
}

fn push_unique_candidate(candidates: &mut Vec<String>, value: String) {
    if !candidates.iter().any(|item| item == &value) {
        candidates.push(value);
    }
}

fn collect_ancestor_roots(collection: &mut Vec<PathBuf>, start: PathBuf, depth: usize) {
    let mut current = Some(start);
    for _ in 0..=depth {
        let Some(path) = current else {
            break;
        };
        push_unique_path(collection, path.clone());
        current = path.parent().map(|parent| parent.to_path_buf());
    }
}

fn push_workspace_binary_candidates(candidates: &mut Vec<PathBuf>, root: &Path) {
    for binary_name in binary_names() {
        push_unique_path(
            candidates,
            root.join("mdship").join("bin").join(binary_name),
        );
        push_unique_path(candidates, root.join("bin").join(binary_name));
    }
}

fn push_path_env_candidates(candidates: &mut Vec<PathBuf>) {
    let Some(path_env) = std::env::var_os("PATH") else {
        return;
    };

    for directory in std::env::split_paths(&path_env) {
        for binary_name in binary_names() {
            let candidate = directory.join(binary_name);
            if candidate.is_file() {
                push_unique_path(candidates, candidate);
            }
        }
    }
}

fn push_unique_path(collection: &mut Vec<PathBuf>, candidate: PathBuf) {
    if !collection.iter().any(|item| item == &candidate) {
        collection.push(candidate);
    }
}

fn binary_names() -> &'static [&'static str] {
    #[cfg(target_os = "windows")]
    {
        &["mdship.exe", "mdship"]
    }

    #[cfg(not(target_os = "windows"))]
    {
        &["mdship"]
    }
}
