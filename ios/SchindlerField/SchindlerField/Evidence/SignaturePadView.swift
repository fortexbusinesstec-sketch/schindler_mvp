import SwiftUI
import UIKit

struct SignaturePadView: View {
  @Binding var strokes: [[CGPoint]]
  var lineWidth: CGFloat = 2.5
  var ink: Color = .primary

  var body: some View {
    Canvas { context, _ in
      for stroke in strokes where stroke.count > 1 {
        var path = Path()
        path.move(to: stroke[0])
        for point in stroke.dropFirst() {
          path.addLine(to: point)
        }
        context.stroke(path, with: .color(ink), lineWidth: lineWidth)
      }
    }
    .background(SchindlerTheme.card)
    .gesture(
      DragGesture(minimumDistance: 0)
        .onChanged { value in
          if strokes.isEmpty {
            strokes = [[value.location]]
            return
          }
          let isNewStroke = value.translation == .zero
          if isNewStroke {
            strokes.append([value.location])
          } else {
            strokes[strokes.count - 1].append(value.location)
          }
        }
    )
    .clipShape(RoundedRectangle(cornerRadius: 8))
    .accessibilityLabel("Área de firma")
    .frame(minHeight: SchindlerTheme.minTap * 3)
  }
}

enum SignatureRenderer {
  static func pngData(strokes: [[CGPoint]], size: CGSize = CGSize(width: 600, height: 200)) -> Data? {
    let format = UIGraphicsImageRendererFormat.default()
    format.opaque = true
    format.scale = 1
    let renderer = UIGraphicsImageRenderer(size: size, format: format)
    let image = renderer.image { ctx in
      UIColor.white.setFill()
      ctx.fill(CGRect(origin: .zero, size: size))
      UIColor.black.setStroke()
      let path = UIBezierPath()
      path.lineWidth = 2.5
      path.lineCapStyle = .round
      path.lineJoinStyle = .round
      for stroke in strokes where stroke.count > 1 {
        path.removeAllPoints()
        path.move(to: stroke[0])
        for point in stroke.dropFirst() {
          path.addLine(to: point)
        }
        path.stroke()
      }
    }
    return image.pngData()
  }
}
