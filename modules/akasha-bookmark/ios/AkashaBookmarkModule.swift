import ExpoModulesCore

/// 「ファイル」アプリで選んだフォルダへのアクセス権を、アプリを閉じても覚えておくための部品。
/// 失敗しても例外を投げず、error に理由を入れて返す（検証用なので理由をそのまま画面に出したい）。
public final class AkashaBookmarkModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AkashaBookmark")

    // 選んだ直後（アクセス中）のフォルダから、覚えておくための印（base64）を作る
    AsyncFunction("makeBookmark") { (uri: String) -> [String: Any] in
      guard let url = URL(string: uri) else { return ["error": "URLにできない: \(uri)"] }
      let started = url.startAccessingSecurityScopedResource()
      defer { if started { url.stopAccessingSecurityScopedResource() } }
      do {
        let data = try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
        return ["bookmark": data.base64EncodedString(), "accessStarted": started]
      } catch {
        return ["error": "ブックマーク作成に失敗: \(error.localizedDescription)", "accessStarted": started]
      }
    }

    // 保存しておいた印から、フォルダのURLを取り戻してアクセスを開始する（閉じるのはアプリ終了まで放置）
    AsyncFunction("resolveBookmark") { (b64: String) -> [String: Any] in
      guard let data = Data(base64Encoded: b64) else { return ["error": "base64として読めない"] }
      var stale = false
      do {
        let url = try URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        let started = url.startAccessingSecurityScopedResource()
        var newBookmark: String? = nil
        if stale {
          newBookmark = (try? url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil))?.base64EncodedString()
        }
        var result: [String: Any] = ["uri": url.absoluteString, "stale": stale, "accessStarted": started]
        if let nb = newBookmark { result["newBookmark"] = nb }
        return result
      } catch {
        return ["error": "ブックマークを開けない: \(error.localizedDescription)"]
      }
    }
  }
}
