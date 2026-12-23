import SwiftUI

struct NowPlaying: View {
    @ObservedObject var player: Player
    @ObservedObject var library: Library
    @Binding var page: Int
    @State private var showVolume = false
    @State private var hideVolume: Task<Void, Never>?
    @Environment(\.isLuminanceReduced) private var dimmed
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        let live = player.playing || player.connecting
        let tint = Art.colour(player.song, \.primary, .surf)
        GeometryReader { proxy in
            let w = proxy.size.width, h = proxy.size.height
            TimelineView(.animation(minimumInterval: 1 / 30, paused: dimmed || calm)) { timeline in
                let time = calm ? 0 : timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 7200)
                ZStack {
                    Painting(place: Art.place(player.song), time: time).id(Art.place(player.song))
                        .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .opacity))
                    LinearGradient(stops: [.init(color: .black.opacity(0.42), location: 0), .init(color: .clear, location: 0.36),
                                           .init(color: .clear, location: 0.55), .init(color: .black.opacity(0.7), location: 1)],
                                   startPoint: .top, endPoint: .bottom)
                    Listener(outfit: Art.outfit(player.song), awake: live, time: time)
                        .frame(width: h * 0.345, height: h * 0.345 * 408 / 336).position(x: w / 2, y: h * 0.475)
                        .onTapGesture { player.toggle() }
                    VStack(spacing: 0) {
                        Text(player.song.title).font(.system(size: h * 0.078, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.75)
                        Text(player.connecting ? "Choosing output…" : player.song.artist).font(.system(size: h * 0.054, weight: .semibold, design: .rounded)).lineLimit(1).opacity(0.88)
                        Spacer(minLength: 0)
                        ZStack {
                            if showVolume { Label("\(Int((player.gain * 100).rounded()))%", systemImage: "speaker.wave.2.fill").font(.system(size: 13, weight: .bold, design: .rounded)) }
                            else { WavyBar(value: player.seconds / max(player.song.duration, 1), time: time, moving: player.playing && !calm, tint: tint) }
                        }
                        .frame(height: 14).padding(.horizontal, w * 0.09)
                        .accessibilityElement().accessibilityLabel("Position").accessibilityValue(Song.clock(player.seconds))
                        HStack(spacing: w * 0.05) {
                            skip(-1, "backward.fill", "Previous", w)
                            Button { player.toggle() } label: {
                                Image(systemName: live ? "pause.fill" : "play.fill").font(.system(size: h * 0.105, weight: .bold))
                                    .foregroundStyle(Art.colour(player.song, \.onPrimary, .black)).contentTransition(.symbolEffect(.replace))
                                    .frame(width: h * 0.245, height: h * 0.245)
                                    .background(Cookie(bump: live ? 0.072 : 0, turn: live ? time * 0.34 : 0).fill(tint))
                            }.accessibilityLabel(live ? "Pause" : "Play")
                            skip(1, "forward.fill", "Next", w)
                        }.buttonStyle(.plain).padding(.top, 2)
                    }
                    .padding(.top, h * 0.125).padding(.bottom, h * 0.035).padding(.horizontal, 8)
                    .shadow(color: .black.opacity(0.3), radius: 3, y: 1)
                }
                .frame(width: w, height: h)
            }
            .animation(.spring(duration: 0.55, bounce: 0.3), value: live)
            .animation(.easeOut(duration: 0.7), value: player.song)
        }
        .ignoresSafeArea()
        .focusable()
        .digitalCrownRotation($player.gain, from: 0, through: 1, by: 0.05, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
        .onChange(of: player.gain) { _, _ in
            showVolume = true
            hideVolume?.cancel()
            hideVolume = Task {
                try? await Task.sleep(for: .seconds(1.6))
                if !Task.isCancelled { showVolume = false }
            }
        }
    }

    private func skip(_ way: Int, _ icon: String, _ name: String, _ w: CGFloat) -> some View {
        Button { player.skip(way) } label: {
            Image(systemName: icon).font(.system(size: w * 0.085, weight: .bold)).foregroundStyle(Art.colour(player.song, \.onSecondaryContainer, .white))
                .frame(width: w * 0.22, height: w * 0.19).background(Art.colour(player.song, \.secondaryContainer, .gray), in: Capsule())
        }.accessibilityLabel(name)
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
                Text("\(library.songs.count) songs")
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
                        Portrait(song: song).frame(width: 36, height: 36).clipShape(Circle())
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

/// A song's own cover, or its listener in front of its place.
struct Portrait: View {
    let song: Song
    var body: some View {
        if !song.isDemo, FileManager.default.fileExists(atPath: song.cover.path) { Cover(song: song) }
        else { ZStack { Painting(place: Art.place(song)); Listener(outfit: Art.outfit(song), awake: true).padding(2).offset(y: 4) } }
    }
}
