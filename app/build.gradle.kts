plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.emmanuelquintana.capri"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.emmanuelquintana.capri"
        // Android 7.0 (API 24): los «paquete no válido» de los teléfonos viejos eran por minSdk 26
        minSdk = 24
        targetSdk = 35
        // Capri Android's own numbering (MAJOR.MINOR.PATCH), not the desktop's;
        // versionCode = MAJOR*10000 + MINOR*100 + PATCH, always above the old 5xx builds
<<<<<<< HEAD
        versionCode = 11702
        versionName = "1.17.2"
=======
        versionCode = 11800
        versionName = "1.18.0"
>>>>>>> origin/claude/project-thread-l4y08i
        // Emma's beta channel (.github/workflows/beta.yml, Beta.kt): -PcapriBeta=N makes "<version>-beta.N",
        // same versionCode, so the release of that version later installs over it
        (project.findProperty("capriBeta") as String?)?.let { versionName += "-beta.$it" }
        val betaBranch = (project.findProperty("capriBetaBranch") as? String)?.takeIf { it in setOf("next", "codex", "chromebook") } ?: "next"
        buildConfigField("String", "BETA_BRANCH", "\"$betaBranch\"")
        // her service is only reachable from outside (adb, CI's screenshots) in debug builds
        manifestPlaceholders["serviceExported"] = "false"
    }

    buildFeatures { buildConfig = true }

    // dos versiones: «github» (la de siempre: APK, se actualiza sola desde GitHub Releases) y «play»
    // (Google Play: AAB, sin autoactualizador ni instalar APKs, sin accesibilidad ni Termux, sin donar por PayPal, API 36)
    flavorDimensions += "store"
    productFlavors {
        create("github") {
            dimension = "store"
            buildConfigField("boolean", "SELF_UPDATE", "true")
            buildConfigField("boolean", "PEEK", "true")
            buildConfigField("boolean", "PILOT", "true")
            buildConfigField("boolean", "DONATE", "true")
        }
        create("play") {
            dimension = "store"
            targetSdk = 36
            buildConfigField("boolean", "SELF_UPDATE", "false")
            buildConfigField("boolean", "PEEK", "false")
            buildConfigField("boolean", "PILOT", "false")
            buildConfigField("boolean", "DONATE", "false")
        }
    }

    // CI signs with a key from secrets when there is one (updates then install over each other);
    // otherwise with the debug key, which is fine to sideload
    val releaseKey = System.getenv("CAPRI_KEYSTORE")?.let { file(it) }?.takeIf { it.exists() }
    signingConfigs {
        if (releaseKey != null) {
            create("release") {
                storeFile = releaseKey
                storePassword = System.getenv("CAPRI_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CAPRI_KEY_ALIAS")
                keyPassword = System.getenv("CAPRI_KEY_PASSWORD")
                // (1.10.1) "no pueden instalar en Huawei": the old signature too (v1, JAR), next to v2/v3.
                // Some phones' installers and file managers (Huawei's among them) check only that one.
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        debug {
            manifestPlaceholders["serviceExported"] = "true"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName(if (releaseKey != null) "release" else "debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    lint {
        // the report is kept as a CI artifact; a warning doesn't stop the APK
        abortOnError = false
        // el informe en XML: android.yml busca ahí las APIs que Android 7 no tiene (NewApi) sin comprobar la versión
        xmlReport = true
        enable += listOf("NewApi")
    }

    packaging {
        // (1.12.2) JNA's libraries for chips no Android 8+ phone has: 400 KB less to install
        jniLibs.excludes += listOf("lib/armeabi/**", "lib/mips/**", "lib/mips64/**")
        // (1.12.4) "el paquete parece no ser válido" on many phones: her libraries compressed again, as every
        // installer knows them (the APK goes from 87 to about 55 MB, less to download and less to cut short)
        jniLibs.useLegacyPackaging = true
    }

    androidResources {
        // her pictures are already compressed (png, webp): stored as is, read straight from the APK
        noCompress += listOf("png", "webp", "woff2")
    }
}

// CHANGELOG.md (the repo's root) inside the APK too, with its translations (changelog/<lang>.md):
// the app's What's new tab reads the one in its language
abstract class CopyChangelog : DefaultTask() {
    @get:InputFile abstract val source: RegularFileProperty
    @get:InputDirectory abstract val translations: DirectoryProperty
    @get:OutputDirectory abstract val out: DirectoryProperty

    @TaskAction
    fun run() {
        source.get().asFile.copyTo(out.get().file("CHANGELOG.md").asFile, overwrite = true)
        translations.get().asFile.listFiles { f -> f.name.endsWith(".md") }?.forEach {
            it.copyTo(out.get().file("changelog/${it.name}").asFile, overwrite = true)
        }
    }
}

val copyChangelog = tasks.register<CopyChangelog>("copyChangelog") {
    source.set(rootProject.layout.projectDirectory.file("CHANGELOG.md"))
    translations.set(rootProject.layout.projectDirectory.dir("changelog"))
}
androidComponents {
    onVariants { variant -> variant.sources.assets?.addGeneratedSourceDirectory(copyChangelog, CopyChangelog::out) }
}

// (1.12.0) her passive ears (WakeWord.kt): Vosk, a small offline speech model that listens for her name all the
// time without the recognizer's beeps. Its models are downloaded by the app (one per language), not bundled.
dependencies {
    testImplementation("junit:junit:4.13.2")
    implementation("com.alphacephei:vosk-android:0.3.75@aar")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    // (1.16) BankGuard: Shizuku lets her give herself the one permission that steps her aside from banks, with no computer
    implementation("androidx.core:core-ktx:1.13.1") // (1.17) ResourcesCompat: her fonts on Android 7
    implementation("dev.rikka.shizuku:api:13.1.5")
    implementation("dev.rikka.shizuku:provider:13.1.5")
    implementation("com.squareup.okhttp3:okhttp:4.12.0") // GPT Live (GptLive.kt): the Realtime API speaks WebSocket
    // (1.12.0) "Entrar con Google" for her account (Account.kt): Android's account picker
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    // (1.17.0) «foto del ticket» (Receipt.kt): the text reader of Google Play services (unbundled: the model is not in the app)
    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.1")
    // (1.18, layer 2) the watch app (module :wear) talks to the phone over the Data Layer (WearBridge.kt)
    implementation("com.google.android.gms:play-services-wearable:18.2.0")
    // (1.18) «Instalar en el reloj» (WatchNodes.kt): opens the store page on the watch
    implementation("androidx.wear:wear-remote-interactions:1.1.0")
}
