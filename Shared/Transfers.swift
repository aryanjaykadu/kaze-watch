import Foundation
import Combine
import WatchConnectivity

// All published state is changed on the main queue. The delegate callbacks
// pin temporary files to disk before handing them to the library.
final class Transfers: NSObject, ObservableObject, WCSessionDelegate, URLSessionDownloadDelegate, @unchecked Sendable {
    static let shared = Transfers()
    static let identifier = "kaze.mp3.background"
    @Published private(set) var sending = Set<String>()
    @Published private(set) var progress: Double?
    @Published private(set) var watchReady = false
    @Published var status: String?
    var finishedEvents: (() -> Void)?
    private var started = false
    private lazy var network: URLSession = {
        let configuration = URLSessionConfiguration.background(withIdentifier: Self.identifier)
        configuration.sessionSendsLaunchEvents = true
        configuration.isDiscretionary = false
        configuration.httpMaximumConnectionsPerHost = 1
        return URLSession(configuration: configuration, delegate: self, delegateQueue: nil)
    }()

    func start() {
        guard !started else { return }
        started = true
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
        network.getAllTasks { tasks in
            DispatchQueue.main.async {
                if let task = tasks.first, task.state == .running, self.progress == nil {
                    self.progress = task.progress.fractionCompleted
                }
            }
        }
        Task { @MainActor in Library.shared.drain() }
    }

    func download(_ text: String) throws {
        guard progress == nil else { return }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed), url.scheme?.lowercased() == "https",
              url.host?.isEmpty == false, url.user == nil, url.password == nil else { throw MusicError.link }
        progress = 0
        status = nil
        let request = network.downloadTask(with: url)
        request.resume()
    }

    func cancelDownload() {
        network.getAllTasks { tasks in tasks.forEach { $0.cancel() } }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        if max(totalBytesExpectedToWrite, totalBytesWritten) >= LibraryFiles.maximum {
            downloadTask.cancel()
            report(MusicError.size.localizedDescription)
        } else if totalBytesExpectedToWrite > 0 {
            let fraction = Double(totalBytesWritten) / Double(totalBytesExpectedToWrite)
            DispatchQueue.main.async { self.progress = fraction }
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didFinishDownloadingTo location: URL) {
        guard let response = downloadTask.response as? HTTPURLResponse,
              response.url?.scheme?.lowercased() == "https" else {
            report(MusicError.link.localizedDescription)
            return
        }
        guard response.statusCode == 200 else {
            report(MusicError.response(response.statusCode).localizedDescription)
            return
        }
        let name = response.suggestedFilename ?? response.url?.lastPathComponent ?? "Download.mp3"
        receive(location, name: name)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        DispatchQueue.main.async {
            self.progress = nil
            if let error, (error as NSError).code != NSURLErrorCancelled {
                self.status = "Download failed. " + error.localizedDescription
            }
        }
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        DispatchQueue.main.async {
            let complete = self.finishedEvents
            self.finishedEvents = nil
            complete?()
        }
    }

    private func report(_ message: String) {
        DispatchQueue.main.async { self.status = message }
    }

    private func receive(_ url: URL, name: String) {
        do {
            try LibraryFiles.stage(url, name: name)
            Task { @MainActor in Library.shared.drain() }
        } catch { report("Couldn’t store the file. " + error.localizedDescription) }
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState,
                 error: Error?) {
        if let error { report(error.localizedDescription) }
        #if os(iOS)
        DispatchQueue.main.async { self.refreshWatch() }
        #endif
    }

    func session(_ session: WCSession, didReceive file: WCSessionFile) {
        receive(file.fileURL, name: file.metadata?["name"] as? String ?? "Watch song.mp3")
    }

    #if os(iOS)
    func send(_ song: Song) {
        refreshWatch()
        guard watchReady else {
            status = "Pair your Apple Watch, install Kaze and open it once."
            return
        }
        guard !sending.contains(song.id) else { return }
        sending.insert(song.id)
        WCSession.default.transferFile(song.url, metadata: ["id": song.id, "name": song.title + ".mp3"])
        status = "Queued for your watch. Keep the devices nearby."
    }

    func refreshWatch() {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else {
            watchReady = false
            return
        }
        let session = WCSession.default
        watchReady = session.isPaired && session.isWatchAppInstalled
        sending = Set(session.outstandingFileTransfers.compactMap { $0.file.metadata?["id"] as? String })
    }

    func cancelSend(_ song: Song) {
        guard WCSession.isSupported() else { return }
        WCSession.default.outstandingFileTransfers
            .filter { $0.file.metadata?["id"] as? String == song.id }.forEach { $0.cancel() }
        refreshWatch()
    }

    func sessionWatchStateDidChange(_ session: WCSession) {
        DispatchQueue.main.async { self.refreshWatch() }
    }

    func sessionDidBecomeInactive(_ session: WCSession) {
        DispatchQueue.main.async { self.watchReady = false }
    }

    func sessionDidDeactivate(_ session: WCSession) { session.activate() }

    func session(_ session: WCSession, didFinish fileTransfer: WCSessionFileTransfer, error: Error?) {
        DispatchQueue.main.async {
            self.refreshWatch()
            self.status = error.map { "Transfer failed. " + $0.localizedDescription } ?? "Delivered to Apple Watch."
        }
    }
    #endif
}
