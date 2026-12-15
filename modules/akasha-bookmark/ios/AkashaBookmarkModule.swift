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

    // 一覧：クラウド（File Provider）の置き場は、普通に読むと「開けない」になるので NSFileCoordinator を通して読む
    AsyncFunction("listDirectory") { (uri: String) -> [String: Any] in
      guard let url = URL(string: uri) else { return ["error": "URLにできない: \(uri)"] }
      let started = url.startAccessingSecurityScopedResource()
      defer { if started { url.stopAccessingSecurityScopedResource() } }
      var entries: [[String: Any]] = []
      var innerError: String? = nil
      var coordError: NSError? = nil
      let keys: [URLResourceKey] = [.isDirectoryKey, .fileSizeKey, .nameKey]
      let coordinator = NSFileCoordinator(filePresenter: nil)
      coordinator.coordinate(readingItemAt: url, options: [], error: &coordError) { readURL in
        do {
          let items = try FileManager.default.contentsOfDirectory(at: readURL, includingPropertiesForKeys: keys, options: [])
          for it in items {
            let v = try? it.resourceValues(forKeys: Set(keys))
            entries.append([
              "uri": it.absoluteString,
              "name": v?.name ?? it.lastPathComponent,
              "isDir": v?.isDirectory ?? it.hasDirectoryPath,
              "size": v?.fileSize ?? -1
            ])
          }
        } catch {
          innerError = akashaErrInfo(error)
        }
      }
      if let ce = coordError { return ["error": "coordinator失敗: " + akashaErrInfo(ce), "accessStarted": started] }
      if let ie = innerError { return ["error": "読み込み失敗: " + ie, "accessStarted": started] }
      return ["entries": entries, "accessStarted": started]
    }

    // ファイルを端末に実体化する（クラウドだけにあるファイルは、ここでダウンロード完了まで待つ）
    AsyncFunction("materialize") { (uri: String) -> [String: Any] in
      guard let url = URL(string: uri) else { return ["error": "URLにできない: \(uri)"] }
      let started = url.startAccessingSecurityScopedResource()
      defer { if started { url.stopAccessingSecurityScopedResource() } }
      var size: Int64 = -1
      var innerError: String? = nil
      var coordError: NSError? = nil
      let coordinator = NSFileCoordinator(filePresenter: nil)
      coordinator.coordinate(readingItemAt: url, options: [], error: &coordError) { readURL in
        do {
          let attrs = try FileManager.default.attributesOfItem(atPath: readURL.path)
          size = (attrs[.size] as? NSNumber)?.int64Value ?? -1
          let h = try FileHandle(forReadingFrom: readURL)
          _ = try h.read(upToCount: 1)
          try h.close()
        } catch {
          innerError = akashaErrInfo(error)
        }
      }
      if let ce = coordError { return ["error": "coordinator失敗: " + akashaErrInfo(ce)] }
      if let ie = innerError { return ["error": "読み込み失敗: " + ie] }
      return ["size": size]
    }

    // フォルダを作る（既にあれば何もしない）
    AsyncFunction("makeDirectory") { (parentUri: String, name: String) -> [String: Any] in
      guard let parent = URL(string: parentUri) else { return ["error": "URLにできない: \(parentUri)"] }
      let started = parent.startAccessingSecurityScopedResource()
      defer { if started { parent.stopAccessingSecurityScopedResource() } }
      let target = parent.appendingPathComponent(name, isDirectory: true)
      var innerError: String? = nil
      var coordError: NSError? = nil
      let coordinator = NSFileCoordinator(filePresenter: nil)
      coordinator.coordinate(writingItemAt: target, options: [], error: &coordError) { w in
        do {
          try FileManager.default.createDirectory(at: w, withIntermediateDirectories: true, attributes: nil)
        } catch {
          innerError = akashaErrInfo(error)
        }
      }
      if let ce = coordError { return ["error": "coordinator失敗: " + akashaErrInfo(ce)] }
      if let ie = innerError { return ["error": "作成失敗: " + ie] }
      return ["uri": target.absoluteString]
    }

    // 移動（削除はしない）。移動先は「フォルダ」の uri
    AsyncFunction("moveItem") { (srcUri: String, destDirUri: String) -> [String: Any] in
      guard let src = URL(string: srcUri), let destDir = URL(string: destDirUri) else { return ["error": "URLにできない"] }
      let s1 = src.startAccessingSecurityScopedResource()
      let s2 = destDir.startAccessingSecurityScopedResource()
      defer {
        if s1 { src.stopAccessingSecurityScopedResource() }
        if s2 { destDir.stopAccessingSecurityScopedResource() }
      }
      let dest = destDir.appendingPathComponent(src.lastPathComponent)
      var innerError: String? = nil
      var coordError: NSError? = nil
      let coordinator = NSFileCoordinator(filePresenter: nil)
      coordinator.coordinate(writingItemAt: src, options: .forMoving, writingItemAt: dest, options: .forReplacing, error: &coordError) { a, b in
        do {
          try FileManager.default.moveItem(at: a, to: b)
        } catch {
          innerError = akashaErrInfo(error)
        }
      }
      if let ce = coordError { return ["error": "coordinator失敗: " + akashaErrInfo(ce)] }
      if let ie = innerError { return ["error": "移動失敗: " + ie] }
      return ["uri": dest.absoluteString]
    }
  }
}

/// エラーの種類（domain と code と下層）をそのままログに出して、原因を特定しやすくする
private func akashaErrInfo(_ e: Error) -> String {
  let ns = e as NSError
  var s = "\(ns.domain)#\(ns.code) \(ns.localizedDescription)"
  if let u = ns.userInfo[NSUnderlyingErrorKey] as? NSError {
    s += " / 下層 \(u.domain)#\(u.code) \(u.localizedDescription)"
  }
  return s
}
