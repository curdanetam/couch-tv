package dev.couchtv.ontv

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

object OwnBrief {
    private const val URL_KEY = "own_brief_url"
    private const val KEY_KEY = "own_brief_key"
    private const val MAX_BYTES = 32 * 1024
    private const val KEEP_MS = 60_000L
    private val DATE = Regex("\\d{4}-\\d{2}-\\d{2}")
    private val KEY = Regex("[A-Za-z0-9_-]{32,200}")
    private val cache = HashMap<String, Triple<Long, Int, String>>()

    data class Answer(val status: Int, val body: String)

    fun configured(): Boolean = Store.str(URL_KEY) != null && Store.str(KEY_KEY) != null

    fun configure(b: JSONObject) {
        val url = b.optString("url").trim().trimEnd('/')
        val key = b.optString("key").trim()
        val u = runCatching { URL(url) }.getOrNull()
        if (u == null || u.protocol != "https" || u.host.isNullOrEmpty() || u.userInfo != null || !u.query.isNullOrEmpty()) {
            throw ApiError(400, "url must be a plain https address")
        }
        if (!KEY.matches(key)) throw ApiError(400, "key must be 32 to 200 letters, digits, - or _")
        Store.putStr(URL_KEY, url)
        Store.putStr(KEY_KEY, key)
        synchronized(cache) { cache.clear() }
    }

    fun forget() {
        Store.putStr(URL_KEY, null)
        Store.putStr(KEY_KEY, null)
        synchronized(cache) { cache.clear() }
    }

    fun get(date: String?): Answer {
        if (date == null || !DATE.matches(date)) return Answer(400, JSONObject().put("error", "add ?date=YYYY-MM-DD").toString())
        val base = Store.str(URL_KEY) ?: return Answer(503, JSONObject().put("error", "brief not set up").toString())
        val key = Store.str(KEY_KEY) ?: return Answer(503, JSONObject().put("error", "brief not set up").toString())
        val now = System.currentTimeMillis()
        synchronized(cache) { cache[date]?.let { (at, s, b) -> if (now - at < KEEP_MS) return Answer(s, b) } }
        val answer = try { fetch("$base?date=$date", key) } catch (e: Exception) {
            return Answer(502, JSONObject().put("error", "brief could not be read just now").toString())
        }
        if (answer.status == 200 || answer.status == 404) synchronized(cache) {
            cache[date] = Triple(now, answer.status, answer.body)
            if (cache.size > 8) cache.entries.sortedBy { it.value.first }.take(4).forEach { cache.remove(it.key) }
        }
        return answer
    }

    private fun fetch(url: String, key: String): Answer {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 6000; c.readTimeout = 10000
            c.instanceFollowRedirects = false
            c.setRequestProperty("Authorization", "Bearer $key")
            c.setRequestProperty("Accept", "application/json")
            val status = c.responseCode
            if (status != 200 && status != 404) {
                return Answer(502, JSONObject().put("error", "brief mailbox answered $status").toString())
            }
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(8 * 1024)
            (if (status == 200) c.inputStream else c.errorStream)?.use { s ->
                while (out.size() < MAX_BYTES) {
                    val n = s.read(buf, 0, minOf(buf.size, MAX_BYTES - out.size()))
                    if (n < 0) break
                    out.write(buf, 0, n)
                }
            }
            val text = String(out.toByteArray(), Charsets.UTF_8)
            if (status == 200) runCatching { JSONObject(text) }.getOrElse {
                return Answer(502, JSONObject().put("error", "brief mailbox sent something unreadable").toString())
            }
            return Answer(status, if (status == 200) text else JSONObject().put("error", "no brief").toString())
        } finally { c.disconnect() }
    }
}
