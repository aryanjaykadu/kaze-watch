import java.util.Properties

plugins { id("com.android.application") }

val keys = Properties().apply { rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "app.kaze"
    compileSdk = 36
    defaultConfig { applicationId = "app.kaze.watch"; minSdk = 30; targetSdk = 36; versionCode = 1; versionName = "2.0" }
    signingConfigs { if (keys.isNotEmpty()) create("kaze") { storeFile = rootProject.file(keys.getProperty("file")); storePassword = keys.getProperty("password"); keyAlias = "kaze"; keyPassword = keys.getProperty("password") } }
    buildTypes { release { isMinifyEnabled = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "rules.pro"); signingConfig = signingConfigs.findByName("kaze") ?: signingConfigs.getByName("debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    androidResources { noCompress += listOf("onnx", "wasm", "mp3", "webp") }
    lint { checkReleaseBuilds = false }
}

// The songs and forms come from core, one folder up from android.
val assets = tasks.register<Sync>("kazeAssets") {
    into(layout.projectDirectory.dir("src/main/assets"))
    from("../../core") { include("songs/*.mp3", "forms.json", "art/*") }
}
tasks.named("preBuild") { dependsOn(assets) }
