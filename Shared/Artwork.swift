import SwiftUI
import ImageIO

extension Color {
    static let surf = Color(red: 0.48, green: 0.90, blue: 0.84)
}

struct Seascape: View {
    var body: some View {
        Canvas { context, size in
            let w = size.width, h = size.height
            let sky = Gradient(colors: [Color(red: 0.12, green: 0.23, blue: 0.38),
                                        Color(red: 0.94, green: 0.52, blue: 0.34), .orange])
            context.fill(Path(CGRect(origin: .zero, size: size)),
                         with: .linearGradient(sky, startPoint: .zero, endPoint: CGPoint(x: 0, y: h * 0.83)))
            let sun = CGRect(x: w * 0.55, y: h * 0.19, width: w * 0.28, height: w * 0.28)
            context.fill(Path(ellipseIn: sun), with: .color(Color(red: 1, green: 0.86, blue: 0.59)))
            for i in 0..<4 {
                let y = h * (0.47 + CGFloat(i) * 0.095)
                let direction: CGFloat = i.isMultiple(of: 2) ? 1 : -1
                var ridge = Path()
                ridge.move(to: CGPoint(x: 0, y: y))
                ridge.addCurve(to: CGPoint(x: w, y: y - h * 0.06 * direction),
                               control1: CGPoint(x: w * 0.32, y: y - h * 0.19 * direction),
                               control2: CGPoint(x: w * 0.67, y: y + h * 0.22 * direction))
                ridge.addLine(to: CGPoint(x: w, y: h))
                ridge.addLine(to: CGPoint(x: 0, y: h))
                ridge.closeSubpath()
                let tone = Double(i) * 0.085
                context.fill(ridge, with: .color(Color(red: 0.31-tone, green: 0.48-tone, blue: 0.55-tone)))
            }
        }
    }
}

struct Cover: View {
    let song: Song
    var body: some View {
        if !song.isDemo, let source = CGImageSourceCreateWithURL(song.cover as CFURL, nil),
           let cover = CGImageSourceCreateImageAtIndex(source, 0, nil) {
            Image(decorative: cover, scale: 1).resizable().scaledToFill()
        } else {
            Seascape()
        }
    }
}

struct AddLink: View {
    @ObservedObject var transfers: Transfers
    @Environment(\.dismiss) private var dismiss
    @State private var url = ""
    @State private var issue: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("https://…", text: $url)
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                        #endif
                    Button("Download") {
                        do {
                            try transfers.download(url)
                            dismiss()
                        } catch { issue = error.localizedDescription }
                    }
                    .disabled(url.isEmpty || transfers.progress != nil)
                } footer: {
                    Text(issue ?? "Paste a direct HTTPS link to an MP3 under 150 MB. Links to streaming pages won’t work.")
                }
            }
            .navigationTitle("MP3 link")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
    }
}

struct DownloadRow: View {
    @ObservedObject var transfers: Transfers
    var body: some View {
        if let amount = transfers.progress {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 5) {
                    Text("Downloading").font(.caption)
                    if amount > 0 { ProgressView(value: min(amount, 1)) }
                    else { ProgressView().controlSize(.small) }
                }
                Button { transfers.cancelDownload() } label: {
                    Image(systemName: "xmark.circle.fill")
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Cancel download")
            }
        }
    }
}
