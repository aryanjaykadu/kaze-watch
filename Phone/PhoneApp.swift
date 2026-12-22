import SwiftUI
import UniformTypeIdentifiers
import UIKit

final class PhoneDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     handleEventsForBackgroundURLSession identifier: String,
                     completionHandler: @escaping () -> Void) {
        guard identifier == Transfers.identifier else { completionHandler(); return }
        Transfers.shared.finishedEvents = completionHandler
        Transfers.shared.start()
    }
}

@main
struct KazePhone: App {
    @UIApplicationDelegateAdaptor(PhoneDelegate.self) private var delegate
    var body: some Scene { WindowGroup { TransferView().preferredColorScheme(.dark) } }
}

struct TransferView: View {
    @ObservedObject var library = Library.shared
    @ObservedObject var transfers = Transfers.shared
    @Environment(\.scenePhase) private var phase
    @State private var files = false
    @State private var link = false
    @State private var copying = false
    @State private var deletion: Song?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ZStack(alignment: .bottomLeading) {
                        Seascape()
                        LinearGradient(colors: [.clear, .black.opacity(0.78)], startPoint: .top, endPoint: .bottom)
                        VStack(alignment: .leading, spacing: 7) {
                            Label(transfers.watchReady ? "Watch app installed" : "Waiting for watch",
                                  systemImage: "applewatch").font(.subheadline.weight(.medium))
                            Text("Your music, offline.").font(.title2.bold())
                            Text("Choose an MP3, then tap the watch beside it to send a copy.")
                                .font(.callout).foregroundStyle(.white.opacity(0.9))
                        }
                        .padding(18)
                    }
                    .frame(minHeight: 198)
                    .clipShape(RoundedRectangle(cornerRadius: 22))
                }.listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                Section {
                    Button { files = true } label: { Label("Import from Files", systemImage: "folder.badge.plus") }
                        .disabled(copying)
                    Button { link = true } label: { Label("Download from link", systemImage: "arrow.down.circle") }
                        .disabled(transfers.progress != nil)
                    DownloadRow(transfers: transfers)
                    if copying || library.working { ProgressView("Importing music") }
                    if let message = transfers.status {
                        Text(message).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Section {
                    if library.songs.isEmpty {
                        Text("Your imported MP3s will appear here.").foregroundStyle(.secondary)
                    }
                    ForEach(library.songs) { song in
                        let waiting = transfers.sending.contains(song.id)
                        HStack(spacing: 12) {
                            Cover(song: song).frame(width: 52, height: 52).clipShape(RoundedRectangle(cornerRadius: 10))
                            VStack(alignment: .leading, spacing: 4) {
                                Text(song.title).font(.headline).lineLimit(1)
                                Text(waiting ? "Queued for transfer" : song.artist)
                                    .font(.subheadline).lineLimit(1).foregroundStyle(.secondary)
                                Text("\(Song.clock(song.duration)) · \(song.size)").font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button {
                                if waiting { transfers.cancelSend(song) }
                                else { transfers.send(song) }
                            } label: {
                                Image(systemName: waiting ? "xmark.circle" : "applewatch")
                                    .font(.title2).frame(width: 44, height: 44)
                                    .background(Color.surf.opacity(0.12), in: Circle())
                            }
                            .buttonStyle(.borderless)
                            .accessibilityLabel(waiting ? "Cancel transfer" : "Send to watch")
                        }
                        .swipeActions {
                            if !waiting {
                                Button("Remove", role: .destructive) { deletion = song }
                            }
                        }
                    }
                } header: {
                    Text("On iPhone · \(library.space)")
                } footer: {
                    Text("Transfers may finish in the background. Check the watch library before leaving your phone behind. Removing a track here keeps the watch copy.")
                }
            }
            .navigationTitle("Kaze")
            .sheet(isPresented: $link) { AddLink(transfers: transfers) }
            .fileImporter(isPresented: $files, allowedContentTypes: [.mp3], allowsMultipleSelection: true) { result in
                do { importFiles(try result.get()) }
                catch { library.notice = error.localizedDescription }
            }
            .confirmationDialog("Remove from this iPhone?", isPresented: Binding(
                get: { deletion != nil }, set: { if !$0 { deletion = nil } }
            ), titleVisibility: .visible, presenting: deletion) { song in
                Button("Remove \(song.title)", role: .destructive) { library.remove(song) }
            }
            .alert("Music library", isPresented: Binding(get: { library.notice != nil },
                   set: { if !$0 { library.notice = nil } })) {
                Button("OK") { library.notice = nil }
            } message: { Text(library.notice ?? "") }
            .onAppear { transfers.start() }
            .onChange(of: phase) { _, value in
                if value == .active { transfers.refreshWatch(); library.drain() }
            }
        }
        .tint(.surf)
    }

    private func importFiles(_ urls: [URL]) {
        copying = true
        Task {
            for file in urls {
                do {
                    try await Task.detached(priority: .userInitiated) {
                        let scoped = file.startAccessingSecurityScopedResource()
                        defer { if scoped { file.stopAccessingSecurityScopedResource() } }
                        var coordinatorError: NSError?
                        var copyError: Error?
                        NSFileCoordinator().coordinate(readingItemAt: file, options: [], error: &coordinatorError) { url in
                            do { try LibraryFiles.stage(url, name: file.lastPathComponent, copy: true) }
                            catch { copyError = error }
                        }
                        if let error = coordinatorError ?? copyError { throw error }
                    }.value
                    library.drain()
                } catch { library.notice = file.lastPathComponent + " · " + error.localizedDescription }
            }
            copying = false
        }
    }
}
