import Foundation

/// Baja un archivo grande a disco con progreso. Solo por Wi-Fi (sin datos del celular ni de punto de acceso) salvo que se pida otra cosa.
final class EarsFileDownloader: NSObject, URLSessionDownloadDelegate {
    private var session: URLSession?
    private var continuation: CheckedContinuation<Void, Error>?
    private var destination: URL?
    private var onBytes: ((Int64) -> Void)?
    private var failure: Error?
    private var finished = false

    struct DownloadError: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    /// Deja el archivo en [to] (ya movido, sin verificar). [onBytes] recibe los bytes que van de este archivo.
    func download(_ url: URL, to: URL, anyNetwork: Bool, onBytes: @escaping (Int64) -> Void) async throws {
        let config = URLSessionConfiguration.default
        config.allowsExpensiveNetworkAccess = anyNetwork
        config.allowsConstrainedNetworkAccess = anyNetwork
        config.timeoutIntervalForRequest = 60
        config.timeoutIntervalForResource = 60 * 60
        let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        self.session = session
        self.destination = to
        self.onBytes = onBytes
        try? FileManager.default.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: to)
        defer { session.finishTasksAndInvalidate() }
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
                self.continuation = c
                session.downloadTask(with: url).resume()
            }
        } onCancel: {
            session.invalidateAndCancel()
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
                    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        onBytes?(totalBytesWritten)
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        if let http = downloadTask.response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            failure = DownloadError(message: "HTTP \(http.statusCode)")
            return
        }
        guard let destination else { return }
        do {
            try FileManager.default.moveItem(at: location, to: destination)
        } catch {
            failure = error
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard !finished else { return }
        finished = true
        if let error {
            continuation?.resume(throwing: error)
        } else if let failure {
            continuation?.resume(throwing: failure)
        } else {
            continuation?.resume()
        }
        continuation = nil
    }
}
