import SwiftUI

struct NowPlaying: View {
    @ObservedObject var player: Player
    @ObservedObject var library: Library
    @Binding var page: Int
    @State private var showVolume = false
    @State private var hideVolume: Task<Void, Never>?

    var body: some View {
        GeometryReader { proxy in
            let compact = proxy.size.height < 190
            let diameter: CGFloat = compact ? 46 : 54
            ZStack {
                Cover(song: player.song)
                    .frame(width: proxy.size.width, height: proxy.size.height)
                    .scaleEffect(1.48)
                    .blur(radius: player.song.isDemo ? 0 : 9)
                    .overlay(LinearGradient(colors: [.black.opacity(0.15), .black.opacity(0.52), .black],
                                            startPoint: .top, endPoint: .bottom))
                    .ignoresSafeArea()
                    .accessibilityHidden(true)
                VStack(spacing: 3) {
                    HStack {
                        Button { page = 0 } label: { Image(systemName: "music.note.list").frame(width: 36, height: 30) }
                            .accessibilityLabel("Library")
                        Spacer()
                        Button { library.toggle(player.song) } label: {
                            Image(systemName: library.favorites.contains(player.song.id) ? "heart.fill" : "heart")
                                .foregroundStyle(Color.surf).frame(width: 36, height: 30)
                        }.accessibilityLabel(library.favorites.contains(player.song.id) ? "Unlike" : "Like")
                    }.font(.body.weight(.medium)).padding(.horizontal, 8)
                    Spacer(minLength: 0)
                    Text(player.song.title).font(.system(size: compact ? 16 : 19, weight: .semibold, design: .rounded))
                        .lineLimit(1).minimumScaleFactor(0.72).padding(.horizontal, 4)
                    Text(player.connecting ? "Choosing output…" : player.song.artist)
                        .font(.caption).lineLimit(1).foregroundStyle(.white.opacity(0.83))
                    Spacer(minLength: 0)
                    HStack(spacing: 4) {
                        Button { player.skip(-1) } label: {
                            Image(systemName: "backward.fill").frame(width: 40, height: 42)
                        }.accessibilityLabel("Previous")
                        Button { player.toggle() } label: {
                            Image(systemName: player.playing || player.connecting ? "pause.fill" : "play.fill")
                                .font(.title3).foregroundStyle(.black).frame(width: diameter, height: diameter)
                                .background(Color.surf, in: Circle())
                        }.accessibilityLabel(player.playing || player.connecting ? "Pause" : "Play")
                        Button { player.skip(1) } label: {
                            Image(systemName: "forward.fill").frame(width: 40, height: 42)
                        }.accessibilityLabel("Next")
                    }.font(.headline)
                    Spacer(minLength: 0)
                    VStack(spacing: 2) {
                        ProgressView(value: showVolume ? player.gain : min(player.seconds / player.song.duration, 1))
                            .progressViewStyle(.linear).tint(.surf)
                        if showVolume {
                            Label("\(Int((player.gain*100).rounded()))%", systemImage: "speaker.wave.2.fill")
                        } else {
                            HStack {
                                Text(Song.clock(player.seconds))
                                Spacer()
                                Text(Song.clock(player.song.duration))
                            }
                        }
                    }
                    .font(.system(size: 11, weight: .medium, design: .rounded).monospacedDigit())
                    .padding(.horizontal, 18)
                    .padding(.bottom, compact ? 10 : 15)
                }
                .frame(width: proxy.size.width, height: proxy.size.height)
                .buttonStyle(.plain)
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
            .focusable()
            .digitalCrownRotation($player.gain, from: 0, through: 1, by: 0.05, sensitivity: .low,
                                  isContinuous: false, isHapticFeedbackEnabled: true)
            .onChange(of: player.gain) { _, _ in
                showVolume = true
                hideVolume?.cancel()
                hideVolume = Task {
                    try? await Task.sleep(for: .seconds(1.6))
                    if !Task.isCancelled { showVolume = false }
                }
            }
        }
    }
}

struct LibraryView: View {
    @ObservedObject var library: Library
    @ObservedObject var player: Player
    @ObservedObject var transfers: Transfers
    @Binding var page: Int
    @State private var link = false
    @State private var filter = false
    @State private var deletion: Song?

    var body: some View {
        List {
            VStack(alignment: .leading, spacing: 2) {
                Text("On Watch").font(.headline)
                Text(library.songs.count == 1 ? "1 built-in song" : "\(library.songs.count) songs · \(library.space)")
                    .font(.caption2).foregroundStyle(.secondary)
            }.listRowBackground(Color.clear)
            if library.working { ProgressView("Importing") }
            DownloadRow(transfers: transfers)
            Button { link = true } label: { Label("Download MP3", systemImage: "arrow.down.circle") }
                .disabled(transfers.progress != nil)
            Button { filter.toggle() } label: {
                Label(filter ? "All songs" : "Liked only", systemImage: filter ? "music.note.list" : "heart")
            }
            if filter && library.favorites.isEmpty { Text("Tap a heart to like a song.").font(.caption) }
            ForEach(library.songs.filter { !filter || library.favorites.contains($0.id) }) { song in
                Button {
                    player.select(song)
                    page = 1
                } label: {
                    HStack(spacing: 7) {
                        Cover(song: song).frame(width: 32, height: 32).clipShape(RoundedRectangle(cornerRadius: 7))
                        VStack(alignment: .leading) {
                            Text(song.title).lineLimit(1).foregroundStyle(player.song == song ? Color.surf : .white)
                            Text(song.artist).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                        }
                    }
                }
                .swipeActions {
                    if !song.isDemo {
                        Button(role: .destructive) { deletion = song } label: {
                            Label("Delete", systemImage: "trash")
                        }
                    }
                }
            }
            Text("You can also send MP3s from Kaze on iPhone.")
                .font(.caption2).foregroundStyle(.secondary).listRowBackground(Color.clear)
        }
        .sheet(isPresented: $link) { AddLink(transfers: transfers) }
        .confirmationDialog("Remove from this watch?", isPresented: Binding(
            get: { deletion != nil }, set: { if !$0 { deletion = nil } }
        ), titleVisibility: .visible, presenting: deletion) { song in
            Button("Remove \(song.size)", role: .destructive) { library.remove(song) }
        }
    }
}

struct PlaybackOptions: View {
    @ObservedObject var player: Player
    var body: some View {
        List {
            Text("Playback").font(.headline).listRowBackground(Color.clear)
            HStack {
                Button { player.seek(player.seconds - 15) } label: { Image(systemName: "gobackward.15") }
                    .accessibilityLabel("Back 15 seconds")
                Spacer()
                Text(Song.clock(player.seconds)).font(.caption.monospacedDigit())
                Spacer()
                Button { player.seek(player.seconds + 15) } label: { Image(systemName: "goforward.15") }
                    .accessibilityLabel("Forward 15 seconds")
            }.buttonStyle(.plain)
            Toggle(isOn: $player.shuffle) { Label("Shuffle", systemImage: "shuffle") }
            Button {
                player.loop = player.loop == .off ? .all : player.loop == .all ? .one : .off
            } label: {
                Label(player.loop == .off ? "Repeat off" : player.loop == .all ? "Repeat all" : "Repeat one",
                      systemImage: player.loop == .one ? "repeat.1" : "repeat")
                    .foregroundStyle(player.loop == .off ? Color.white : .surf)
            }
            Text("Turn the crown on Now Playing to adjust volume.")
                .font(.caption2).foregroundStyle(.secondary).listRowBackground(Color.clear)
        }
    }
}
