package io.github.emmanuelquintana.capri

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File

/**
 * The downloaded update, read-only, for Android's own installer screen (and nothing else: not
 * exported, only a granted read of this one file). Like a browser handing over its download.
 */
class ApkProvider : ContentProvider() {
    // the update (capri.apk) or, since 1.13.0, an APK you handed her to install (in.apk, ShareActivity)
    private fun file(uri: Uri): File =
        if (uri.lastPathSegment == "in.apk" || uri.lastPathSegment == "photo.jpg") File(File(context!!.cacheDir, "inbox").apply { mkdirs() }, uri.lastPathSegment!!)
        else File(File(context!!.cacheDir, "updates"), "capri.apk")

    override fun onCreate() = true

    override fun getType(uri: Uri) = if (uri.lastPathSegment == "photo.jpg") "image/jpeg" else "application/vnd.android.package-archive"

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor =
        ParcelFileDescriptor.open(file(uri),
            if (uri.lastPathSegment == "photo.jpg" && mode.contains('w')) ParcelFileDescriptor.MODE_READ_WRITE or ParcelFileDescriptor.MODE_CREATE or ParcelFileDescriptor.MODE_TRUNCATE
            else ParcelFileDescriptor.MODE_READ_ONLY)

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, args: Array<out String>?, sort: String?): Cursor {
        val f = file(uri)
        return MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply { addRow(arrayOf<Any>(when (f.name) { "in.apk" -> "App.apk"; "photo.jpg" -> "photo.jpg"; else -> "Capri.apk" }, f.length())) }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?) = 0

    companion object {
        fun uri(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/capri.apk")
        /** (1.13.0) where the phone's camera puts the picture you take for her (the Chat tab's 📷) */
        fun photo(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/photo.jpg")
        fun inbox(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/in.apk")
    }
}
