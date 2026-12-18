// Actionsから認証済みのPOSTを受ける。取得先はリクエストから指定させない。
function doPost(e) {
  const settings = PropertiesService.getScriptProperties();
  const token = settings.getProperty("TOKEN");
  const reply = value => ContentService.createTextOutput(JSON.stringify(value));
  if (!token || token.length < 32 || e.postData?.contents !== token) return reply({ error: "auth" });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1)) return reply({ error: "busy" });
  try {
    if (settings.getProperty("MODE") !== "live") return reply({ error: "disabled" });
    const wait = Number(settings.getProperty("LAST_START")) + 600000 - Date.now();
    if (wait > 90000) return reply({ error: "interval" });
    if (wait > 0) Utilities.sleep(wait);
    settings.setProperty("LAST_START", String(Date.now()));
    const files = {};
    const names = Array.from({ length: 10 }, (_, i) => "dspMlineZl16_" + (i + 1));
    for (const name of names.concat("nationalHighway", "localRoad")) {
      const url = "https://info-road.hdb.hkd.mlit.go.jp/snowplow/json/" + name + ".json";
      const response = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
      const body = response.getContentText();
      if (response.getResponseCode() !== 200 || !body.trimStart().startsWith("[")) {
        settings.setProperty("MODE", "stopped");
        return reply({ error: "source", status: response.getResponseCode() });
      }
      files[url] = body;
    }
    const page = "https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/view_01.html";
    const html = UrlFetchApp.fetch(page, { followRedirects: false, muteHttpExceptions: true });
    files[page] = html.getContentText();
    if (html.getResponseCode() !== 200 || /Request Rejected/i.test(files[page])) {
      settings.setProperty("MODE", "stopped");
      return reply({ error: "source" });
    }
    const blob = Utilities.newBlob(JSON.stringify(files), "application/json", "files.json");
    return reply({ fetchedAt: new Date().toISOString(), gzip: Utilities.base64Encode(Utilities.gzip(blob).getBytes()) });
  } finally {
    lock.releaseLock();
  }
}
