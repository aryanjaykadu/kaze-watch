import Foundation
import AVFoundation
import Combine
import CryptoKit
import ImageIO

struct Song: Codable, Identifiable, Equatable {
    let id: String
    let title: String
    let artist: String
    let duration: TimeInterval
    let bytes: Int64
    let added: Date

    var isDemo: Bool { Song.builtIn.contains { $0.id == id } }
    var folder: URL { LibraryFiles.music.appendingPathComponent(id, isDirectory: true) }
    var url: URL {
        if id == "waterline", let demo = Bundle.main.url(forResource: "Waterline", withExtension: "mp3") { return demo }
        if isDemo, let song = Bundle.main.url(forResource: id, withExtension: "mp3", subdirectory: "songs") { return song }
        return folder.appendingPathComponent("audio.mp3")
    }
    var cover: URL { folder.appendingPathComponent("cover.jpg") }
    var size: String { ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file) }

    static let demo = Song(id: "waterline", title: "At the Waterline", artist: "Kaze",
                           duration: 36, bytes: 0, added: .distantPast)
    /// Songs composed for Kaze. They come with the watch app.
    static let builtIn: [Song] = [demo] + [
        ("brick-by-brick", "Brick by Brick", 46.98),
        ("overclock", "Overclock", 45.0),
        ("nave", "Nave", 48.0),
        ("coin-door", "Coin Door", 38.94),
        ("benthic", "Benthic", 48.0),
        ("perigee", "Perigee", 48.0),
        ("dust-jacket", "Dust Jacket", 47.0),
        ("kerosene", "Kerosene", 43.48),
        ("podium", "Podium", 48.0),
        ("windowsill", "Windowsill", 46.41)
    ].map { Song(id: $0.0, title: $0.1, artist: "Kaze", duration: $0.2, bytes: 0, added: .distantPast) }
    static func clock(_ interval: TimeInterval) -> String {
        let seconds = interval.isFinite ? max(Int(interval), 0) : 0
        return String(format: "%d:%02d", seconds / 60, seconds % 60)
    }
}

enum MusicError: LocalizedError {
    case invalid, size, link, response(Int)
    var errorDescription: String? {
        switch self {
        case .invalid: return "This file isn’t a playable MP3."
        case .size: return "Choose an MP3 smaller than 150 MB."
        case .link: return "Use a direct HTTPS link to an MP3 file."
        case .response(let code): return "The download server returned HTTP \(code)."
        }
    }
}

// A delegate's temporary URL expires as soon as its callback returns. Move it
// to an inbox first. A suspended import then resumes the next time Kaze opens.
enum LibraryFiles {
    static let fm = FileManager.default
    static let root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Kaze", isDirectory: true)
    static let music = root.appendingPathComponent("Music", isDirectory: true)
    static let inbox = root.appendingPathComponent("Inbox", isDirectory: true)
    static let maximum: Int64 = 150_000_000

    static func create(_ url: URL) throws {
        try fm.createDirectory(at: url, withIntermediateDirectories: true,
                               attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
    }

    static func contents(_ url: URL) -> [URL] {
        (try? fm.contentsOfDirectory(at: url, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)) ?? []
    }

    static func stage(_ url: URL, name: String, copy: Bool = false) throws {
        let size = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
        guard size.isRegularFile == true, let bytes = size.fileSize, bytes > 0 else { throw MusicError.invalid }
        guard bytes < maximum else { throw MusicError.size }
        let id = UUID().uuidString
        let scratch = inbox.appendingPathComponent("." + id, isDirectory: true)
        try create(scratch)
        do {
            let audio = scratch.appendingPathComponent("audio.mp3")
            try Data(name.utf8).write(to: scratch.appendingPathComponent("name"))
            if copy { try fm.copyItem(at: url, to: audio) }
            else { try fm.moveItem(at: url, to: audio) }
            try fm.setAttributes([.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication],
                                 ofItemAtPath: audio.path)
            try fm.moveItem(at: scratch, to: inbox.appendingPathComponent(id, isDirectory: true))
        } catch {
            try? fm.removeItem(at: scratch)
            throw error
        }
    }

    static func saved() -> [Song] {
        contents(music).compactMap { folder -> Song? in
            guard let data = try? Data(contentsOf: folder.appendingPathComponent("record.json")),
                  let song = try? JSONDecoder().decode(Song.self, from: data),
                  folder.lastPathComponent == song.id, fm.fileExists(atPath: song.url.path) else { return nil }
            return song
        }.sorted { $0.added > $1.added }
    }

    static func store(_ folder: URL) async throws -> Song? {
        let file = folder.appendingPathComponent("audio.mp3")
        let handle = try FileHandle(forReadingFrom: file)
        defer { try? handle.close() }
        var digest = SHA256()
        var bytes: Int64 = 0
        while let chunk = try handle.read(upToCount: 256 * 1024), !chunk.isEmpty {
            bytes += Int64(chunk.count)
            digest.update(data: chunk)
        }
        let id = digest.finalize().map { String(format: "%02x", $0) }.joined()
        if fm.fileExists(atPath: music.appendingPathComponent(id).path) {
            try fm.removeItem(at: folder)
            return nil
        }

        let asset = AVURLAsset(url: file)
        let duration = try await asset.load(.duration).seconds
        guard duration.isFinite, duration > 0, try await asset.load(.isPlayable),
              let track = try await asset.loadTracks(withMediaType: .audio).first else { throw MusicError.invalid }
        let formats = try await track.load(.formatDescriptions)
        guard formats.contains(where: { CMFormatDescriptionGetMediaSubType($0) == kAudioFormatMPEGLayer3 }) else {
            throw MusicError.invalid
        }
        let fields = (try? await asset.load(.commonMetadata)) ?? []
        func value(_ key: AVMetadataKey) async -> String? {
            guard let item = fields.first(where: { $0.commonKey == key }),
                  let raw = try? await item.load(.stringValue) else { return nil }
            let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            return text.isEmpty ? nil : String(text.prefix(220))
        }
        let name = (try? String(contentsOf: folder.appendingPathComponent("name"), encoding: .utf8)) ?? "Untitled"
        let fallback = (name as NSString).deletingPathExtension
        let title = await value(.commonKeyTitle) ?? (fallback.isEmpty ? "Untitled" : fallback)
        let artist = await value(.commonKeyArtist) ?? "Unknown artist"
        if let cover = fields.first(where: { $0.commonKey == .commonKeyArtwork }),
           let data = try? await cover.load(.dataValue), data.count < 15_000_000 {
            makeThumbnail(data, at: folder.appendingPathComponent("cover.jpg"))
        }
        let song = Song(id: id, title: title, artist: artist, duration: duration, bytes: bytes, added: Date())
        try create(music)
        try JSONEncoder().encode(song).write(to: folder.appendingPathComponent("record.json"), options: .atomic)
        try fm.moveItem(at: folder, to: song.folder)
        return song
    }

    private static func makeThumbnail(_ data: Data, at url: URL) {
        let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                       kCGImageSourceCreateThumbnailWithTransform: true,
                                       kCGImageSourceThumbnailMaxPixelSize: 320]
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let output = CGImageDestinationCreateWithURL(url as CFURL, "public.jpeg" as CFString, 1, nil) else { return }
        CGImageDestinationAddImage(output, thumbnail, nil)
        CGImageDestinationFinalize(output)
    }
}

@MainActor
final class Library: ObservableObject {
    static let shared = Library()
    @Published private(set) var songs = LibraryFiles.saved()
    @Published var notice: String?
    @Published var working = false
    @Published var favorites = Set(UserDefaults.standard.stringArray(forKey: "stars") ?? [])

    init() {
        #if os(watchOS)
        songs.append(contentsOf: Song.builtIn)
        #endif
    }

    var space: String {
        ByteCountFormatter.string(fromByteCount: songs.reduce(0) { $0 + $1.bytes }, countStyle: .file)
    }

    func toggle(_ song: Song) {
        if !favorites.insert(song.id).inserted { favorites.remove(song.id) }
        UserDefaults.standard.set(Array(favorites), forKey: "stars")
    }

    func remove(_ song: Song) {
        guard !song.isDemo else { return }
        do {
            try FileManager.default.removeItem(at: song.folder)
            songs.removeAll { $0.id == song.id }
            if favorites.contains(song.id) { toggle(song) }
        } catch { notice = error.localizedDescription }
    }

    func drain() {
        guard !working else { return }
        working = true
        Task {
            defer { working = false }
            while let next = LibraryFiles.contents(LibraryFiles.inbox).first {
                do {
                    if let song = try await LibraryFiles.store(next) { songs.insert(song, at: 0) }
                    else { notice = "That song is already in your library." }
                } catch {
                    notice = "Import failed. " + error.localizedDescription
                    do { try FileManager.default.removeItem(at: next) }
                    catch { break }
                }
            }
        }
    }
}
