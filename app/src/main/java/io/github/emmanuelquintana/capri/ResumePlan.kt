package io.github.emmanuelquintana.capri

/**
 * (1.17.1) What a resumed download does with the half file it finds. A half file that is already whole (the app was
 * closed after the last byte, before the check) or that no longer fits the pack makes the server answer 416 to
 * "bytes=N-"; that used to end as «error 416» again and again. The file is still checked by size and SHA-256 after.
 */
object ResumePlan {
    enum class Start { FRESH, RESUME, WHOLE }
    enum class Reply { APPEND, RESTART, WHOLE, DROP, FAIL }

    /** Before asking: nothing / a part to go on from / a part that is already the whole file (no request at all). */
    fun start(have: Long, total: Long): Start = when {
        have <= 0L || have > total -> Start.FRESH
        have == total -> Start.WHOLE
        else -> Start.RESUME
    }

    /** After the server answered the request (sent with a Range only when [have] > 0). */
    fun reply(code: Int, have: Long, total: Long, dropped: Boolean): Reply = when {
        code == 200 -> Reply.RESTART
        code == 206 -> Reply.APPEND
        code == 416 && have == total -> Reply.WHOLE
        code == 416 && have > 0 && !dropped -> Reply.DROP
        else -> Reply.FAIL
    }
}
