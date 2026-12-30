//! Vérification des versions : serveur HTTP local d'exemple, jamais GitHub.

use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use octogit_update::{check_at, newest_update, ReleaseNotes, Update};

fn release(tag: &str, draft: bool, prerelease: bool) -> String {
    format!(
        r#"{{"tag_name":"{tag}","draft":{draft},"prerelease":{prerelease},"html_url":"https://github.com/jeanalexandre/octogit/releases/tag/{tag}","body":"notes"}}"#
    )
}

/// Release dont le corps est `body` (`None` : champ `null`), échappé en JSON.
fn release_with_body(tag: &str, body: Option<&str>) -> String {
    serde_json::json!({
        "tag_name": tag,
        "draft": false,
        "prerelease": false,
        "html_url": format!("https://github.com/jeanalexandre/octogit/releases/tag/{tag}"),
        "body": body,
    })
    .to_string()
}

fn list(items: &[String]) -> String {
    format!("[{}]", items.join(","))
}

fn notes(version: &str, text: &str) -> ReleaseNotes {
    ReleaseNotes {
        version: version.to_string(),
        url: format!("https://github.com/jeanalexandre/octogit/releases/tag/v{version}"),
        notes: text.to_string(),
    }
}

/// Mise à jour attendue pour une seule release plus récente que l'installée (corps `notes`).
fn update(version: &str) -> Result<Option<Update>, String> {
    Ok(Some(Update {
        version: version.to_string(),
        url: format!("https://github.com/jeanalexandre/octogit/releases/tag/v{version}"),
        releases: vec![notes(version, "notes")],
    }))
}

#[test]
fn distribuer_ca_12_every_stable_release_since_the_installed_one_is_listed_newest_first() {
    let json = list(&[
        release_with_body("v1.2.0", Some("installed")),
        release_with_body("v1.2.1", Some("# 1.2.1\n\n- fix <b>raw</b> & \"quotes\"\n")),
        release_with_body(
            "v1.3.0",
            Some("## 1.3.0\r\n\r\n**new** [link](https://example.com/)"),
        ),
        release_with_body("v1.1.0", Some("older")),
    ]);
    let found = newest_update(&json, "1.2.0").unwrap().unwrap();
    assert_eq!(found.version, "1.3.0");
    assert_eq!(
        found.releases,
        vec![
            notes(
                "1.3.0",
                "## 1.3.0\r\n\r\n**new** [link](https://example.com/)"
            ),
            notes("1.2.1", "# 1.2.1\n\n- fix <b>raw</b> & \"quotes\"\n"),
        ]
    );
}

#[test]
fn distribuer_ca_12_drafts_and_prereleases_are_not_listed() {
    let json = list(&[
        release("v1.2.1", false, false),
        release("v1.2.5", true, false),
        release("v1.3.0-rc.1", false, true),
        release("v1.3.0", false, true),
    ]);
    let found = newest_update(&json, "1.2.0").unwrap().unwrap();
    assert_eq!(found.releases, vec![notes("1.2.1", "notes")]);
}

#[test]
fn distribuer_ca_15_a_removed_release_has_no_entry_in_the_list() {
    let both = list(&[
        release("v1.2.1", false, false),
        release("v1.3.0", false, false),
    ]);
    let versions = |json: &str| -> Vec<String> {
        newest_update(json, "1.2.0")
            .unwrap()
            .unwrap()
            .releases
            .into_iter()
            .map(|r| r.version)
            .collect()
    };
    assert_eq!(versions(&both), ["1.3.0", "1.2.1"]);
    assert_eq!(
        versions(&list(&[release("v1.2.1", false, false)])),
        ["1.2.1"]
    );
}

#[test]
fn distribuer_ca_4_a_missing_or_null_body_is_an_empty_text() {
    let missing = r#"[{"tag_name":"v1.3.0","html_url":"https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0"}]"#;
    assert_eq!(
        newest_update(missing, "1.2.0").unwrap().unwrap().releases,
        vec![notes("1.3.0", "")]
    );
    let null = list(&[release_with_body("v1.3.0", None)]);
    assert_eq!(
        newest_update(&null, "1.2.0").unwrap().unwrap().releases,
        vec![notes("1.3.0", "")]
    );
}

#[test]
fn distribuer_ca_12_an_equal_installed_version_gives_an_empty_list_and_no_update() {
    let json = list(&[release("v1.2.0", false, false)]);
    assert_eq!(newest_update(&json, "1.2.0"), Ok(None));
}

#[test]
fn distribuer_ca_4_the_body_reaches_the_caller_unchanged_through_check_at() {
    let body = "# Title\n\n<script>alert(1)</script>\n\n    code\n\u{e9}\u{1f419}";
    let server = serve(200, &list(&[release_with_body("v1.3.0", Some(body))]));
    let found = check_at(&server.url, "1.2.0").unwrap().unwrap();
    assert_eq!(found.releases, vec![notes("1.3.0", body)]);
}

/// Serveur d'exemple : répond `status` et `body` à chaque requête, note la première ligne de chacune.
struct Server {
    url: String,
    requests: Arc<Mutex<Vec<String>>>,
}

fn serve(status: u16, body: &str) -> Server {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!(
        "http://{}/repos/jeanalexandre/octogit/releases",
        listener.local_addr().unwrap()
    );
    let requests = Arc::new(Mutex::new(Vec::new()));
    let seen = requests.clone();
    let body = body.to_string();
    thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { break };
            let mut buffer = [0u8; 4096];
            let read = stream.read(&mut buffer).unwrap_or(0);
            let text = String::from_utf8_lossy(&buffer[..read]).to_string();
            seen.lock()
                .unwrap()
                .push(text.lines().next().unwrap_or("").to_string());
            let response = format!(
                "HTTP/1.1 {status} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            );
            let _ = stream.write_all(response.as_bytes());
        }
    });
    Server { url, requests }
}

#[test]
fn distribuer_ca_4_a_newer_stable_release_is_returned_with_the_address_of_its_page() {
    let server = serve(200, &list(&[release("v1.3.0", false, false)]));
    assert_eq!(check_at(&server.url, "1.2.0"), update("1.3.0"));
}

#[test]
fn distribuer_ca_5_only_the_list_of_releases_is_requested_once_per_check() {
    let server = serve(200, &list(&[release("v1.3.0", false, false)]));
    check_at(&server.url, "1.2.0").unwrap();
    let requests = server.requests.lock().unwrap();
    assert_eq!(requests.len(), 1);
    assert!(requests[0].starts_with("GET /repos/jeanalexandre/octogit/releases "));
}

#[test]
fn distribuer_ca_4_the_newest_of_several_stable_releases_wins() {
    let json = list(&[
        release("v1.2.5", false, false),
        release("v1.4.0", false, false),
        release("v1.3.0", false, false),
    ]);
    let found = newest_update(&json, "1.2.0").unwrap().unwrap();
    let expected = update("1.4.0").unwrap().unwrap();
    assert_eq!((found.version, found.url), (expected.version, expected.url));
}

#[test]
fn distribuer_ca_6_an_equal_or_older_version_gives_nothing() {
    let json = list(&[
        release("v1.2.0", false, false),
        release("v1.1.0", false, false),
    ]);
    assert_eq!(newest_update(&json, "1.2.0"), Ok(None));
    assert_eq!(newest_update(&json, "1.3.0"), Ok(None));
}

#[test]
fn distribuer_ca_6_a_draft_or_a_prerelease_alone_gives_nothing() {
    let json = list(&[
        release("v1.2.0", false, false),
        release("v1.3.0", true, false),
        release("v1.4.0-rc.1", false, true),
        release("v1.5.0", false, true),
    ]);
    assert_eq!(newest_update(&json, "1.2.0"), Ok(None));
}

#[test]
fn distribuer_ca_6_a_stable_release_wins_over_newer_drafts_and_prereleases() {
    let json = list(&[
        release("v1.9.0", true, false),
        release("v1.8.0", false, true),
        release("v1.3.0", false, false),
    ]);
    assert_eq!(newest_update(&json, "1.2.0"), update("1.3.0"));
}

#[test]
fn distribuer_ca_15_a_release_removed_from_the_list_gives_no_notification() {
    let before = list(&[
        release("v1.2.0", false, false),
        release("v1.3.0", false, false),
    ]);
    assert_eq!(newest_update(&before, "1.2.0"), update("1.3.0"));
    let after = list(&[release("v1.2.0", false, false)]);
    assert_eq!(newest_update(&after, "1.2.0"), Ok(None));
}

#[test]
fn distribuer_ca_15_a_release_back_to_prerelease_gives_no_notification() {
    let json = list(&[
        release("v1.2.0", false, false),
        release("v1.3.0", false, true),
    ]);
    assert_eq!(newest_update(&json, "1.2.0"), Ok(None));
}

#[test]
fn distribuer_ca_15_version_1_3_0_installed_and_stable_1_2_1_gives_nothing() {
    let json = list(&[
        release("v1.2.1", false, false),
        release("v1.2.0", false, false),
    ]);
    assert_eq!(newest_update(&json, "1.3.0"), Ok(None));
}

#[test]
fn distribuer_ca_6_an_unreadable_tag_is_ignored() {
    let json = list(&[
        release("latest", false, false),
        release("v1.3", false, false),
        release("nightly-2026", false, false),
        release("v1.3.0", false, false),
    ]);
    assert_eq!(newest_update(&json, "1.2.0"), update("1.3.0"));
    let only_bad = list(&[
        release("latest", false, false),
        release("v1.3", false, false),
    ]);
    assert_eq!(newest_update(&only_bad, "1.2.0"), Ok(None));
}

#[test]
fn distribuer_ca_28_an_unreadable_installed_version_or_answer_is_a_failure_not_up_to_date() {
    assert!(newest_update("not json", "1.2.0").is_err());
    assert!(newest_update("{\"message\":\"Not Found\"}", "1.2.0").is_err());
    assert!(newest_update(&list(&[release("v1.3.0", false, false)]), "dev").is_err());
}

#[test]
fn distribuer_ca_28_invalid_json_from_the_server_is_a_failure() {
    let server = serve(200, "<html>nope</html>");
    assert!(check_at(&server.url, "1.2.0").is_err());
}

#[test]
fn distribuer_ca_28_an_error_status_is_a_failure() {
    for status in [403, 404, 500] {
        let server = serve(status, &list(&[release("v1.3.0", false, false)]));
        assert!(check_at(&server.url, "1.2.0").is_err(), "{status}");
    }
}

#[test]
fn distribuer_ca_28_a_stopped_server_is_a_failure() {
    let url = {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        format!("http://{}/releases", listener.local_addr().unwrap())
    };
    assert!(check_at(&url, "1.2.0").is_err());
}

/// Le délai de 10 s couvre toute la vérification : des en-têtes tardifs ne le relancent pas pour le corps.
#[test]
fn distribuer_ca_28_no_full_answer_after_10_s_is_a_failure() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/releases", listener.local_addr().unwrap());
    thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let _ = stream.read(&mut [0u8; 4096]);
        thread::sleep(Duration::from_secs(5));
        let _ = stream.write_all(b"HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\n");
        // Le corps n'arrive jamais ; la connexion reste ouverte.
        thread::sleep(Duration::from_secs(30));
    });
    let start = Instant::now();
    assert!(check_at(&url, "1.2.0").is_err());
    let elapsed = start.elapsed().as_secs_f32();
    assert!((9.5..12.0).contains(&elapsed), "{elapsed} s");
}
