import SwiftUI
import UniformTypeIdentifiers

/// Tú › Tu cuenta › «Copia de seguridad»: exportar tu copia en ZIP e importar una (sin cuenta). Exportar abre la hoja
/// de compartir del sistema (también sirve para Archivos); importar pide el ZIP con el selector del sistema y
/// confirma antes de cambiar nada.
struct CopyBackupCard: View {
    @State private var shareFile: ShareFile?
    @State private var showImporter = false
    @State private var pendingZip: Data?
    @State private var confirmImport = false
    @State private var notice: String?

    private struct ShareFile: Identifiable {
        let id = UUID()
        let url: URL
    }

    var body: some View {
        SettingsCard(frame: Hud.cyan) {
            SettingsTitle(text: CopyBackupText.text(.title), color: Hud.cyan)
            SettingsBody(text: CopyBackupText.text(.intro))

            Button {
                export()
            } label: {
                Text(CopyBackupText.text(.exportButton).uppercased())
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.line))

            Button {
                showImporter = true
            } label: {
                Text(CopyBackupText.text(.importButton).uppercased())
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(HudButtonStyle(.line))
        }
        .sheet(item: $shareFile) { file in
            ActivityView(items: [file.url])
        }
        .fileImporter(isPresented: $showImporter, allowedContentTypes: [UTType.zip], allowsMultipleSelection: false) { result in
            pick(result)
        }
        .confirmationDialog(
            CopyBackupText.text(.importTitle),
            isPresented: $confirmImport,
            titleVisibility: .visible
        ) {
            Button(CopyBackupText.text(.importConfirm), role: .destructive) {
                runImport()
            }
            Button(CopyBackupText.text(.cancel), role: .cancel) {
                pendingZip = nil
            }
        } message: {
            Text(CopyBackupText.text(.importText))
        }
        .alert(CopyBackupText.text(.title), isPresented: noticeShown) {
            Button(CopyBackupText.text(.ok), role: .cancel) {}
        } message: {
            Text(notice ?? "")
        }
    }

    private var noticeShown: Binding<Bool> {
        Binding(
            get: { notice != nil },
            set: { if !$0 { notice = nil } }
        )
    }

    private func export() {
        do {
            shareFile = ShareFile(url: try CopyBackup.exportZip())
        } catch {
            notice = CopyBackupText.text(.exportFailed)
        }
    }

    /// Lee el ZIP elegido (el selector da una URL con acceso de seguridad) y pide confirmación antes de importar.
    private func pick(_ result: Result<[URL], Error>) {
        guard case .success(let urls) = result, let url = urls.first else { return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer {
            if scoped { url.stopAccessingSecurityScopedResource() }
        }
        do {
            pendingZip = try Data(contentsOf: url)
            confirmImport = true
        } catch {
            notice = CopyBackupText.text(.readFailed)
        }
    }

    private func runImport() {
        guard let zip = pendingZip else { return }
        pendingZip = nil
        do {
            try CopyBackup.restore(zip)
            notice = CopyBackupText.text(.importDone)
        } catch let failure as CopyBackup.Failure {
            notice = CopyBackupText.text(failure.key)
        } catch {
            notice = CopyBackupText.text(.importFailed)
        }
    }
}
