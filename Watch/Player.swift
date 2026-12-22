import AVFoundation
import Combine
import MediaPlayer
import SwiftUI

@MainActor
final class Player: NSObject, ObservableObject, AVAudioPlayerDelegate {
    enum Loop: Int { case off, all, one }

    @Published private(set) var song: Song
    @Published private(set) var playing = false
    @Published private(set) var connecting = false
    @Published private(set) var seconds: Double
    @Published var issue: String?
    @Published var gain: Double = 1 {
        didSet { audio?.volume = Float(gain) }
    }
    @Published var shuffle = UserDefaults.standard.bool(forKey: "shuffle") {
        didSet {
            UserDefaults.standard.set(shuffle, forKey: "shuffle")
            arrange()
        }
    }
    @Published var loop = Loop(rawValue: UserDefaults.standard.integer(forKey: "loop")) ?? .off {
        didSet { UserDefaults.standard.set(loop.rawValue, forKey: "loop") }
    }

    private let library = Library.shared
    private var audio: AVAudioPlayer?
    private var order: [Song] = []
    private var activation = UUID()
    private var timer: Timer?
    private var resumeAfterInterruption = false
    private var lastSavedSecond = -1
    private let defaults = UserDefaults.standard

    override init() {
        let id = UserDefaults.standard.string(forKey: "lastSong")
        let initial = Library.shared.songs.first(where: { $0.id == id }) ?? .demo
        song = initial
        seconds = initial.id == id ? min(initial.duration, UserDefaults.standard.double(forKey: "position")) : 0
        super.init()
        arrange()
        registerControls()
        let notifications = NotificationCenter.default
        notifications.addObserver(self, selector: #selector(interruption(_:)),
                                  name: AVAudioSession.interruptionNotification, object: nil)
        notifications.addObserver(self, selector: #selector(changedRoute(_:)),
                                  name: AVAudioSession.routeChangeNotification, object: nil)
    }

    private func arrange() {
        order = shuffle ? [song] + library.songs.filter { $0.id != song.id }.shuffled() : library.songs
    }

    func libraryChanged() {
        if !library.songs.contains(song) {
            pause()
            song = .demo
            seconds = 0
            audio = nil
            save()
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        }
        if shuffle {
            order.removeAll { !library.songs.contains($0) }
            order.append(contentsOf: library.songs.filter { !order.contains($0) }.shuffled())
        } else { arrange() }
    }

    func select(_ selected: Song) {
        audio?.stop()
        audio = nil
        seconds = 0
        playing = false
        song = selected
        arrange()
        play()
    }

    func toggle() {
        if playing || connecting { pause() }
        else { play() }
    }

    func play() {
        guard !playing else { return }
        let token = UUID()
        activation = token
        connecting = true
        issue = nil
        Task {
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .default, policy: .longFormAudio, options: [])
                let active = try await session.activate()
                guard activation == token else { return }
                connecting = false
                guard active else {
                    issue = "Choose an audio output or connect Bluetooth headphones."
                    return
                }
                try startLocalFile()
            } catch {
                guard activation == token else { return }
                connecting = false
                playing = false
                issue = "Playback unavailable. " + error.localizedDescription
            }
        }
    }

    private func startLocalFile() throws {
        let player = try AVAudioPlayer(contentsOf: song.url)
        player.delegate = self
        player.volume = Float(gain)
        player.currentTime = seconds >= player.duration - 0.1 ? 0 : seconds
        audio = player
        guard player.play() else { throw MusicError.invalid }
        playing = true
        seconds = player.currentTime
        save()
        publish()
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }

    private func tick() {
        guard playing, let audio else { return }
        seconds = audio.currentTime
        if abs(Int(seconds) - lastSavedSecond) >= 10 { save() }
    }

    func save() {
        if playing { seconds = audio?.currentTime ?? seconds }
        defaults.set(song.id, forKey: "lastSong")
        defaults.set(seconds, forKey: "position")
        lastSavedSecond = Int(seconds)
    }

    func pause() {
        activation = UUID()
        connecting = false
        timer?.invalidate()
        audio?.pause()
        save()
        playing = false
        publish()
    }

    func seek(_ position: Double) {
        seconds = max(0, min(song.duration, position))
        audio?.currentTime = seconds
        save()
        publish()
    }

    func skip(_ direction: Int, finished: Bool = false) {
        guard !order.isEmpty else { return }
        if !finished, direction < 0, seconds > 3 { seek(0); return }
        let index = order.firstIndex(of: song) ?? 0
        let next = index + direction
        if finished && next == order.count && loop == .off {
            pause()
            seek(0)
            return
        }
        let reuseSession = playing
        audio?.stop()
        audio = nil
        playing = false
        if !finished || loop != .one { song = order[(next + order.count) % order.count] }
        seconds = 0
        if reuseSession {
            do { try startLocalFile() }
            catch { pause(); issue = error.localizedDescription }
        } else {
            play()
        }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        let completed = ObjectIdentifier(player)
        Task { @MainActor [weak self] in
            guard let self, let audio = self.audio, ObjectIdentifier(audio) == completed else { return }
            if flag { self.skip(1, finished: true) }
            else { self.pause(); self.issue = "This song stopped before it finished." }
        }
    }

    nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        let failed = ObjectIdentifier(player)
        let message = error?.localizedDescription ?? "Couldn’t decode this song."
        Task { @MainActor [weak self] in
            guard let self, let audio = self.audio, ObjectIdentifier(audio) == failed else { return }
            self.pause()
            self.issue = message
        }
    }

    private func publish() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: song.title,
            MPMediaItemPropertyArtist: song.artist,
            MPMediaItemPropertyPlaybackDuration: song.duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: seconds,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0
        ]
    }

    private func registerControls() {
        let remote = MPRemoteCommandCenter.shared()
        func bind(_ command: MPRemoteCommand, _ action: @escaping @MainActor (Player) -> Void) {
            command.isEnabled = true
            command.addTarget { [weak self] _ in
                Task { @MainActor in if let self { action(self) } }
                return .success
            }
        }
        bind(remote.playCommand) { $0.play() }
        bind(remote.pauseCommand) { $0.pause() }
        bind(remote.togglePlayPauseCommand) { $0.toggle() }
        bind(remote.nextTrackCommand) { $0.skip(1) }
        bind(remote.previousTrackCommand) { $0.skip(-1) }
        remote.changePlaybackPositionCommand.isEnabled = true
        remote.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            let seconds = event.positionTime
            Task { @MainActor in self?.seek(seconds) }
            return .success
        }
    }

    @objc private func interruption(_ notification: Notification) {
        guard let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        if type == .began {
            resumeAfterInterruption = playing
            pause()
        } else {
            let flags = notification.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
            if resumeAfterInterruption && AVAudioSession.InterruptionOptions(rawValue: flags).contains(.shouldResume) {
                play()
            }
            resumeAfterInterruption = false
        }
    }

    @objc private func changedRoute(_ notification: Notification) {
        guard let reason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt else { return }
        if reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue && playing { pause() }
    }
}
