package io.github.emmanuelquintana.capri

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/**
 * The downloaded update, read-only, for Android's own installer screen (and nothing else: not
 * exported, only a granted read of this one file). Like a browser handing over its download.
 */
class ApkProvider : ContentProvider() {
    // the update (capri.apk) or, since 1.13.0, an APK you handed her to install (in.apk, ShareActivity)
    private fun file(uri: Uri): File =
        if (uri.lastPathSegment == "in.apk" || uri.lastPathSegment == "photo.jpg" || uri.lastPathSegment == "recap.png") File(File(context!!.cacheDir, "inbox").apply { mkdirs() }, uri.lastPathSegment!!)
        else File(File(context!!.cacheDir, "updates"), "capri.apk")

    override fun onCreate() = true

    // (1.14.0) a Minecraft addon Capri made for you: content://<pkg>.apk/addons/<file>, read-only (Addons.kt)
    private fun isAddon(uri: Uri) = uri.pathSegments.firstOrNull() == "addons"

    // (1.17.0) a conversation you exported (ChatExport.kt): content://<pkg>.apk/exports/<file>, read-only, for sharing
    private fun isExport(uri: Uri) = uri.pathSegments.firstOrNull() == "exports"

    // (1.17.0) a picture Capri drew or asked an AI for (ImageFiles.kt): content://<pkg>.apk/images/<file>, read-only
    private fun isImage(uri: Uri) = uri.pathSegments.firstOrNull() == "images"

    private fun addonFile(uri: Uri): File? {
        val segments = uri.pathSegments
        if (segments.size != 2) return null
        val name = segments[1]
        val exp = isExport(uri)
        val img = isImage(uri)
        val rule = if (exp) EXPORT_NAME else if (img) IMAGE_NAME else ADDON_NAME
        if (!rule.matches(name) || name.contains("..")) return null
        val dir = File(context!!.cacheDir, if (exp) "exports" else if (img) "images" else "addons")
        return File(dir, name).takeIf { it.isFile && it.canonicalPath.startsWith(dir.canonicalPath + File.separator) }
    }

    override fun getType(uri: Uri) = when {
        isExport(uri) -> when (uri.lastPathSegment?.substringAfterLast('.')) {
            "md" -> "text/markdown"
            "json" -> "application/json"
            else -> "text/plain"
        }
        isImage(uri) -> when (uri.lastPathSegment?.substringAfterLast('.')) {
            "png" -> "image/png"
            "jpg" -> "image/jpeg"
            "webp" -> "image/webp"
            else -> "image/vnd.adobe.photoshop"
        }
        isAddon(uri) -> "application/octet-stream"
        uri.lastPathSegment == "photo.jpg" -> "image/jpeg"
        uri.lastPathSegment == "recap.png" -> "image/png"
        else -> "application/vnd.android.package-archive"
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (isAddon(uri) || isExport(uri) || isImage(uri)) {
            val f = addonFile(uri)
            if (f == null || mode.contains('w')) throw FileNotFoundException(uri.toString())
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
        }
        return ParcelFileDescriptor.open(file(uri),
            if (uri.lastPathSegment == "photo.jpg" && mode.contains('w')) ParcelFileDescriptor.MODE_READ_WRITE or ParcelFileDescriptor.MODE_CREATE or ParcelFileDescriptor.MODE_TRUNCATE
            else ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, args: Array<out String>?, sort: String?): Cursor {
        if (isAddon(uri) || isExport(uri) || isImage(uri)) {
            val f = addonFile(uri)
            return MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply {
                if (f != null) addRow(arrayOf<Any>(f.name, f.length()))
            }
        }
        val f = file(uri)
        return MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply { addRow(arrayOf<Any>(when (f.name) { "in.apk" -> "App.apk"; "photo.jpg" -> "photo.jpg"; "recap.png" -> "capri-recap.png"; else -> "Capri.apk" }, f.length())) }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?) = 0

    companion object {
        fun uri(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/capri.apk")
        /** (1.13.0) where the phone's camera puts the picture you take for her (the Chat tab's 📷) */
        fun photo(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/photo.jpg")
        fun inbox(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/in.apk")
        /** (1.16.0) your recap's picture (Recap.kt), in cacheDir/inbox, read-only */
        fun recap(context: android.content.Context): Uri = Uri.parse("content://${context.packageName}.apk/recap.png")
        /** (1.14.0) a Minecraft addon in cacheDir/addons (Addons.kt); the file name is encoded as one path segment */
        fun addon(context: android.content.Context, file: String): Uri =
            Uri.Builder().scheme("content").authority("${context.packageName}.apk").appendPath("addons").appendPath(file).build()
        private val IMAGE_NAME = Regex("^[A-Za-z0-9._-]+\\.(png|jpg|webp|psd)$")
        /** (1.17.0) a picture in cacheDir/images (ImageFiles.kt) */
        fun image(context: android.content.Context, file: String): Uri =
            Uri.Builder().scheme("content").authority("${context.packageName}.apk").appendPath("images").appendPath(file).build()
        private val ADDON_NAME = Regex("^[A-Za-z0-9 ._-]+\\.(mcaddon|mcpack)$")
        /** (1.17.0) a conversation's file name: letters of any language, digits, spaces and . _ ( ) - (no slashes) */
        private val EXPORT_NAME = Regex("^[\\p{L}\\p{N} ._()-]+\\.(md|txt|json)$")
        /** (1.17.0) the URI for a conversation you exported, in cacheDir/exports (ChatExport.kt) */
        fun export(context: android.content.Context, file: String): Uri =
            Uri.Builder().scheme("content").authority("${context.packageName}.apk").appendPath("exports").appendPath(file).build()
    }
}
