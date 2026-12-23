import SwiftUI
import ImageIO

/// Paintings and characters shared with Kaze on the web and on Android. tools/apple_art.py makes them from core/art.
enum Art {
    struct Book: Decodable {
        struct Scene: Decodable { let primary, onPrimary, secondaryContainer, onSecondaryContainer: String }
        let scenes: [String: Scene]
        let forms: [String]
    }
    static let book: Book? = Bundle.main.url(forResource: "art", withExtension: "json", subdirectory: "art")
        .flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Book.self, from: $0) }
    private static let cache = NSCache<NSString, CGImage>()

    static func picture(_ name: String) -> CGImage? {
        if let kept = cache.object(forKey: name as NSString) { return kept }
        guard let url = Bundle.main.url(forResource: name, withExtension: name.hasPrefix("scene-") ? "jpg" : "png", subdirectory: "art"),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
        cache.setObject(image, forKey: name as NSString)
        return image
    }

    private static let homes: [(String, String, String)] = [
        ("waterline", "seaside", "you"), ("brick", "sunset", "goliath"), ("overclock", "meadow", "volt"), ("nave", "misty", "wraith"),
        ("coin", "spring", "bitwise"), ("benthic", "deep", "fathom"), ("perigee", "night", "orbit"), ("dust", "autumn", "ember"),
        ("kerosene", "sunset", "riot"), ("podium", "golden", "halo"), ("windowsill", "winter", "hush")
    ]
    private static func number(_ text: String) -> Int { Int(text.unicodeScalars.reduce(UInt32(2166136261)) { ($0 ^ $1.value) &* 16777619 } >> 4) }

    /// Every song has a place and an outfit, and they never change.
    static func place(_ song: Song) -> String {
        if song.isDemo, let home = homes.first(where: { song.id.contains($0.0) }) { return home.1 }
        let all = (book?.scenes.keys.sorted()) ?? ["seaside"]
        return all[number(song.title + song.artist) % all.count]
    }
    static func outfit(_ song: Song) -> String {
        if song.isDemo, let home = homes.first(where: { song.id.contains($0.0) }) { return home.2 }
        let all = book?.forms ?? ["you"]
        return all[number(song.artist + song.title) % all.count]
    }
    static func colour(_ song: Song, _ role: KeyPath<Book.Scene, String>, _ other: Color) -> Color {
        guard let hex = book?.scenes[place(song)]?[keyPath: role], let value = UInt32(hex.dropFirst(), radix: 16) else { return other }
        return Color(red: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255, blue: Double(value & 255) / 255)
    }
}

/// The landscape, drifting very slowly.
struct Painting: View {
    let place: String
    var time: Double = 0
    var body: some View {
        GeometryReader { box in
            if let image = Art.picture("scene-" + place) {
                let scale = max(box.size.height / CGFloat(image.height), box.size.width / 460)
                Image(decorative: image, scale: 1).resizable().interpolation(.high)
                    .frame(width: CGFloat(image.width) * scale, height: CGFloat(image.height) * scale)
                    .offset(x: -(312 + 24 * sin(time * 0.09)) * scale)
                    .frame(width: box.size.width, height: box.size.height, alignment: .topLeading)
                    .clipped()
            } else { Seascape() }
        }
    }
}

/// The listener. Asleep until there is music.
struct Listener: View {
    let outfit: String
    let awake: Bool
    var time: Double = 0
    private func layer(_ name: String) -> some View {
        Group { if let image = Art.picture(name + "-" + outfit) { Image(decorative: image, scale: 1).resizable().scaledToFit() } }
    }
    var body: some View {
        let blink = awake && time.truncatingRemainder(dividingBy: 4.3) > 4.14
        ZStack {
            layer("body").scaleEffect(x: 1, y: 1 + 0.014 * sin(time * 2), anchor: .bottom)
            layer(awake ? (blink ? "blink" : "head") : "nap")
                .rotationEffect(.degrees(awake ? 2.6 * sin(time * 1.9) : -5 + 2 * sin(time * 1.2)), anchor: UnitPoint(x: 0.5, y: 0.688))
                .offset(y: awake ? 1.2 * abs(sin(time * 3.8)) : 2)
        }
    }
}

/// Material's nine-sided cookie. It relaxes into a circle when the music stops.
struct Cookie: Shape {
    var bump: CGFloat
    var turn: Double = 0
    var animatableData: CGFloat { get { bump } set { bump = newValue } }
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let r = min(rect.width, rect.height) / 2
        for i in 0..<90 {
            let a = Double(i) / 90 * 2 * .pi
            let q = r * (1 - abs(bump) * 0.5 + bump * cos(9 * a))
            let p = CGPoint(x: rect.midX + q * cos(a + turn), y: rect.midY + q * sin(a + turn))
            if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
        }
        path.closeSubpath()
        return path
    }
}

/// Material's wavy progress line.
struct WavyBar: View {
    let value: Double
    let time: Double
    let moving: Bool
    let tint: Color
    var body: some View {
        Canvas { context, size in
            let y = size.height / 2, end = max(3, size.width * min(max(value, 0), 1)), style = StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)
            if end + 7 < size.width - 2 {
                context.stroke(Path { $0.move(to: CGPoint(x: end + 7, y: y)); $0.addLine(to: CGPoint(x: size.width - 2, y: y)) }, with: .color(.white.opacity(0.35)), style: style)
            }
            var wave = Path()
            for x in stride(from: 2.0, through: end, by: 1.5) {
                let ease = min(1, (x - 2) / 8, (end - x) / 8)
                let p = CGPoint(x: x, y: y + (moving ? 2.4 * ease * sin(x / 4.2 - time * 4) : 0))
                if x == 2 { wave.move(to: p) } else { wave.addLine(to: p) }
            }
            context.stroke(wave, with: .color(tint), style: style)
        }
    }
}
