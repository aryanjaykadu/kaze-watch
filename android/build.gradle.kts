plugins { id("com.android.application") version "9.5.3" apply false }

// KAZE_BUILD moves build files out of folders that sync to the cloud.
System.getenv("KAZE_BUILD")?.let { root -> subprojects { layout.buildDirectory.set(file("$root/$name")) } }
