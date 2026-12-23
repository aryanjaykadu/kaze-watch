import SwiftUI
import WatchKit
import WatchConnectivity

final class WatchDelegate: NSObject, WKApplicationDelegate {
    private var pending = [WKWatchConnectivityRefreshBackgroundTask]()
    private var observation: NSKeyValueObservation?

    func applicationDidFinishLaunching() {
        Transfers.shared.start()
        if WCSession.isSupported() {
            observation = WCSession.default.observe(\.hasContentPending, options: [.new]) { [weak self] _, _ in
                DispatchQueue.main.async { self?.completeTransfers() }
            }
        }
    }

    func handle(_ backgroundTasks: Set<WKRefreshBackgroundTask>) {
        for task in backgroundTasks {
            switch task {
            case let transfer as WKWatchConnectivityRefreshBackgroundTask:
                pending.append(transfer)
                completeTransfers()
            case let download as WKURLSessionRefreshBackgroundTask where download.sessionIdentifier == Transfers.identifier:
                let previous = Transfers.shared.finishedEvents
                Transfers.shared.finishedEvents = {
                    previous?()
                    download.setTaskCompletedWithSnapshot(false)
                }
                Transfers.shared.start()
            default:
                task.setTaskCompletedWithSnapshot(false)
            }
        }
    }

    private func completeTransfers() {
        if WCSession.isSupported(), WCSession.default.activationState == .activated,
           WCSession.default.hasContentPending { return }
        pending.forEach { $0.setTaskCompletedWithSnapshot(false) }
        pending.removeAll()
    }
}

@main
struct KazeWatch: App {
    @WKApplicationDelegateAdaptor(WatchDelegate.self) private var delegate
    @StateObject private var player = Player()
    @ObservedObject private var library = Library.shared
    @ObservedObject private var transfers = Transfers.shared
    @Environment(\.scenePhase) private var phase
    @State private var page = 1

    var body: some Scene {
        WindowGroup {
            TabView(selection: $page) {
                LibraryView(library: library, player: player, transfers: transfers, page: $page).tag(0)
                NowPlaying(player: player, library: library, page: $page).tag(1)
                PlaybackOptions(player: player).tag(2)
            }
            .tabViewStyle(.page)
            .tint(.surf)
            .onAppear {
                transfers.start()
                #if DEBUG
                if UserDefaults.standard.bool(forKey: "preview") { player.play() }
                #endif
            }
            .onChange(of: library.songs) { _, _ in player.libraryChanged() }
            .onChange(of: phase) { _, value in
                if value == .active { library.drain() }
                else { player.save() }
            }
            .alert("Kaze", isPresented: Binding(
                get: { player.issue != nil || library.notice != nil || transfers.status != nil },
                set: { if !$0 { player.issue = nil; library.notice = nil; transfers.status = nil } }
            )) { Button("OK") {} } message: {
                Text(player.issue ?? library.notice ?? transfers.status ?? "")
            }
        }
    }
}
