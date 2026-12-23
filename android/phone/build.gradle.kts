import java.util.Properties

plugins { id("com.android.application") }

val keys = Properties().apply { rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "app.kaze"
    compileSdk = 36
    defaultConfig { applicationId = "app.kaze"; minSdk = 26; targetSdk = 36; versionCode = 1; versionName = "2.0" }
    signingConfigs { if (keys.isNotEmpty()) create("kaze") { storeFile = rootProject.file(keys.getProperty("file")); storePassword = keys.getProperty("password"); keyAlias = "kaze"; keyPassword = keys.getProperty("password") } }
    buildTypes { release { isMinifyEnabled = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "rules.pro"); signingConfig = signingConfigs.findByName("kaze") ?: signingConfigs.getByName("debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    androidResources { noCompress += listOf("onnx", "wasm", "mp3") }
    lint { checkReleaseBuilds = false }
}

// The player itself is built in web. Run npm run build there first.
val assets = tasks.register<Sync>("kazeAssets") {
    into(layout.projectDirectory.dir("src/main/assets"))
    from("../../web/dist") { into("web"); exclude("sw.js", "share.jpg") }
}
tasks.named("preBuild") { dependsOn(assets) }
