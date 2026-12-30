// (1.18, layer 2: «Capri en tu reloj») the Wear OS app. Plain Views, no Compose; the same plugins as :app (root build.gradle.kts).
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.emmanuelquintana.capri.wear"
    compileSdk = 36

    defaultConfig {
        // the phone's package, on purpose: the Data Layer matches the two apps by it
        applicationId = "io.github.emmanuelquintana.capri"
        minSdk = 30
        targetSdk = 35
        // the same numbering as :app (versionName and versionCode of the phone app, app/build.gradle.kts)
        versionCode = 5_000_000 + 11800 // watch APK/AAB codes must differ from the phone's in the same Play listing
        versionName = "1.18.0"
        // the beta channel of the phone app (-PcapriBeta=N, the same suffix as :app)
        (project.findProperty("capriBeta") as String?)?.let { versionName += "-beta.$it" }
    }

    // One signing key for the phone app and the watch app: Wearable's Data Layer only talks between apps with the same
    // package AND the same signature. Same rule as :app (CI passes the key as CAPRI_KEYSTORE & co., else the debug key).
    val releaseKey = System.getenv("CAPRI_KEYSTORE")?.let { file(it) }?.takeIf { it.exists() }
    signingConfigs {
        if (releaseKey != null) {
            create("release") {
                storeFile = releaseKey
                storePassword = System.getenv("CAPRI_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CAPRI_KEY_ALIAS")
                keyPassword = System.getenv("CAPRI_KEY_PASSWORD")
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    // no shrinking (the watch app is small); debug stays as it was
    buildTypes {
        release {
            isMinifyEnabled = false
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
}

dependencies {
    implementation("com.google.android.gms:play-services-wearable:18.2.0")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.wear:wear:1.3.0")
    // (1.18, the tile «mosaico») the Tiles API is Guava-based: ListenableFuture and Futures.immediateFuture
    implementation("androidx.wear.tiles:tiles:1.4.1")
    implementation("androidx.wear.protolayout:protolayout:1.2.1")
    implementation("androidx.wear.protolayout:protolayout-material:1.2.1")
    implementation("androidx.wear.protolayout:protolayout-expression:1.2.1")
    implementation("com.google.guava:guava:33.0.0-android")
    implementation("androidx.concurrent:concurrent-futures:1.2.0")
    // (1.18, the face) the text entry fallback when the watch has no dictation: RemoteInputIntentHelper
    implementation("androidx.wear:wear-input:1.1.0")
    // the pure Kotlin tests (FaceMap)
    testImplementation("junit:junit:4.13.2")
}
