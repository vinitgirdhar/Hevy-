import CoreGraphics
import Foundation
import SwiftUI

/// Full SVG `d` path parser supporting M/m, L/l, H/h, V/v, C/c, S/s, Q/q, T/t, A/a, Z/z commands.
/// Caches parsed CGPaths thread-safely for silky 120Hz scrolling in anatomy maps and thumbnails.
public enum SVGPathParser {
    private final class CacheBox: @unchecked Sendable {
        let lock = NSLock()
        var storage: [String: CGPath] = [:]
    }

    private static let cache = CacheBox()

    public static func cgPath(for d: String) -> CGPath {
        cache.lock.lock()
        if let hit = cache.storage[d] {
            cache.lock.unlock()
            return hit
        }
        cache.lock.unlock()

        let parsed = parse(d)
        cache.lock.lock()
        cache.storage[d] = parsed
        cache.lock.unlock()
        return parsed
    }

    public static func path(for d: String) -> Path {
        Path(cgPath(for: d))
    }

    private static func parse(_ d: String) -> CGPath {
        let path = CGMutablePath()
        let bytes = Array(d.utf8)
        let n = bytes.count
        var i = 0

        var cur = CGPoint.zero
        var start = CGPoint.zero
        var lastCubicCtrl: CGPoint? = nil
        var lastQuadCtrl: CGPoint? = nil
        var cmd: UInt8 = 0

        @inline(__always) func isSpaceOrComma(_ b: UInt8) -> Bool {
            b == 32 || b == 9 || b == 10 || b == 13 || b == 44
        }

        @inline(__always) func isCmd(_ b: UInt8) -> Bool {
            (b >= 65 && b <= 90) || (b >= 97 && b <= 122)
        }

        func skipSep() {
            while i < n && isSpaceOrComma(bytes[i]) { i += 1 }
        }

        func hasNumber() -> Bool {
            skipSep()
            guard i < n else { return false }
            let b = bytes[i]
            return (b >= 48 && b <= 57) || b == 43 || b == 45 || b == 46
        }

        func readDouble() -> Double {
            skipSep()
            guard i < n else { return 0 }
            let startIdx = i
            if bytes[i] == 43 || bytes[i] == 45 { i += 1 }
            var sawDot = false
            while i < n {
                let b = bytes[i]
                if b >= 48 && b <= 57 {
                    i += 1
                } else if b == 46 && !sawDot {
                    sawDot = true
                    i += 1
                } else {
                    break
                }
            }
            if i < n && (bytes[i] == 101 || bytes[i] == 69) { // e/E
                i += 1
                if i < n && (bytes[i] == 43 || bytes[i] == 45) { i += 1 }
                while i < n && bytes[i] >= 48 && bytes[i] <= 57 { i += 1 }
            }
            if startIdx == i { return 0 }
            let slice = bytes[startIdx..<i]
            return Double(String(decoding: slice, as: UTF8.self)) ?? 0
        }

        func readFlag() -> Bool {
            skipSep()
            guard i < n else { return false }
            let b = bytes[i]
            if b == 48 || b == 49 {
                i += 1
                return b == 49
            }
            return readDouble() != 0
        }

        while i < n {
            skipSep()
            if i >= n { break }
            if isCmd(bytes[i]) {
                cmd = bytes[i]
                i += 1
            } else if cmd == 0 {
                break
            }

            switch cmd {
            case 77, 109: // M, m
                let rel = cmd == 109
                let x = readDouble()
                let y = readDouble()
                cur = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                path.move(to: cur)
                start = cur
                lastCubicCtrl = nil
                lastQuadCtrl = nil
                cmd = rel ? 108 : 76 // implicit L/l for subsequent coords

            case 76, 108: // L, l
                let rel = cmd == 108
                repeat {
                    let x = readDouble()
                    let y = readDouble()
                    cur = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    path.addLine(to: cur)
                } while hasNumber()
                lastCubicCtrl = nil
                lastQuadCtrl = nil

            case 72, 104: // H, h
                let rel = cmd == 104
                repeat {
                    let x = readDouble()
                    cur = CGPoint(x: rel ? cur.x + x : x, y: cur.y)
                    path.addLine(to: cur)
                } while hasNumber()
                lastCubicCtrl = nil
                lastQuadCtrl = nil

            case 86, 118: // V, v
                let rel = cmd == 118
                repeat {
                    let y = readDouble()
                    cur = CGPoint(x: cur.x, y: rel ? cur.y + y : y)
                    path.addLine(to: cur)
                } while hasNumber()
                lastCubicCtrl = nil
                lastQuadCtrl = nil

            case 67, 99: // C, c
                let rel = cmd == 99
                repeat {
                    let x1 = readDouble(), y1 = readDouble()
                    let x2 = readDouble(), y2 = readDouble()
                    let x = readDouble(), y = readDouble()
                    let c1 = rel ? CGPoint(x: cur.x + x1, y: cur.y + y1) : CGPoint(x: x1, y: y1)
                    let c2 = rel ? CGPoint(x: cur.x + x2, y: cur.y + y2) : CGPoint(x: x2, y: y2)
                    let end = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    path.addCurve(to: end, control1: c1, control2: c2)
                    cur = end
                    lastCubicCtrl = c2
                    lastQuadCtrl = nil
                } while hasNumber()

            case 83, 115: // S, s
                let rel = cmd == 115
                repeat {
                    let c1 = lastCubicCtrl.map { CGPoint(x: 2 * cur.x - $0.x, y: 2 * cur.y - $0.y) } ?? cur
                    let x2 = readDouble(), y2 = readDouble()
                    let x = readDouble(), y = readDouble()
                    let c2 = rel ? CGPoint(x: cur.x + x2, y: cur.y + y2) : CGPoint(x: x2, y: y2)
                    let end = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    path.addCurve(to: end, control1: c1, control2: c2)
                    cur = end
                    lastCubicCtrl = c2
                    lastQuadCtrl = nil
                } while hasNumber()

            case 81, 113: // Q, q
                let rel = cmd == 113
                repeat {
                    let x1 = readDouble(), y1 = readDouble()
                    let x = readDouble(), y = readDouble()
                    let c1 = rel ? CGPoint(x: cur.x + x1, y: cur.y + y1) : CGPoint(x: x1, y: y1)
                    let end = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    path.addQuadCurve(to: end, control: c1)
                    cur = end
                    lastQuadCtrl = c1
                    lastCubicCtrl = nil
                } while hasNumber()

            case 84, 116: // T, t
                let rel = cmd == 116
                repeat {
                    let c1 = lastQuadCtrl.map { CGPoint(x: 2 * cur.x - $0.x, y: 2 * cur.y - $0.y) } ?? cur
                    let x = readDouble(), y = readDouble()
                    let end = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    path.addQuadCurve(to: end, control: c1)
                    cur = end
                    lastQuadCtrl = c1
                    lastCubicCtrl = nil
                } while hasNumber()

            case 65, 97: // A, a (SVG elliptical arc -> cubic Bézier segments)
                let rel = cmd == 97
                repeat {
                    let rx = abs(readDouble())
                    let ry = abs(readDouble())
                    let rotDeg = readDouble()
                    let largeArc = readFlag()
                    let sweep = readFlag()
                    let x = readDouble()
                    let y = readDouble()
                    let end = rel ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
                    addArc(to: path, from: cur, to: end, rx: rx, ry: ry, angleDeg: rotDeg, largeArc: largeArc, sweep: sweep)
                    cur = end
                    lastCubicCtrl = nil
                    lastQuadCtrl = nil
                } while hasNumber()

            case 90, 122: // Z, z
                path.closeSubpath()
                cur = start
                lastCubicCtrl = nil
                lastQuadCtrl = nil
                cmd = 0

            default:
                cmd = 0
            }
        }
        return path
    }

    private static func addArc(
        to path: CGMutablePath,
        from p1: CGPoint,
        to p2: CGPoint,
        rx rxIn: Double,
        ry ryIn: Double,
        angleDeg: Double,
        largeArc: Bool,
        sweep: Bool
    ) {
        guard rxIn > 0, ryIn > 0, p1 != p2 else {
            path.addLine(to: p2)
            return
        }
        let phi = angleDeg * .pi / 180.0
        let cosPhi = cos(phi)
        let sinPhi = sin(phi)

        let dx2 = Double(p1.x - p2.x) / 2.0
        let dy2 = Double(p1.y - p2.y) / 2.0
        let x1p = cosPhi * dx2 + sinPhi * dy2
        let y1p = -sinPhi * dx2 + cosPhi * dy2

        var rx = rxIn
        var ry = ryIn
        let lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if lam > 1 {
            let s = sqrt(lam)
            rx *= s
            ry *= s
        }

        let rx2 = rx * rx
        let ry2 = ry * ry
        let x1p2 = x1p * x1p
        let y1p2 = y1p * y1p
        let num = max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2)
        let den = rx2 * y1p2 + ry2 * x1p2
        let coef = (largeArc == sweep ? -1.0 : 1.0) * (den > 0 ? sqrt(num / den) : 0)
        let cxp = coef * (rx * y1p / ry)
        let cyp = coef * -(ry * x1p / rx)

        let cx = cosPhi * cxp - sinPhi * cyp + Double(p1.x + p2.x) / 2.0
        let cy = sinPhi * cxp + cosPhi * cyp + Double(p1.y + p2.y) / 2.0

        func vecAngle(_ ux: Double, _ uy: Double, _ vx: Double, _ vy: Double) -> Double {
            let dot = ux * vx + uy * vy
            let mag = sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy))
            var ang = acos(max(-1.0, min(1.0, mag > 0 ? dot / mag : 1.0)))
            if ux * vy - uy * vx < 0 { ang = -ang }
            return ang
        }

        let ux = (x1p - cxp) / rx
        let uy = (y1p - cyp) / ry
        let vx = (-x1p - cxp) / rx
        let vy = (-y1p - cyp) / ry

        let theta1 = vecAngle(1, 0, ux, uy)
        var dTheta = vecAngle(ux, uy, vx, vy)
        if !sweep && dTheta > 0 { dTheta -= 2 * .pi }
        else if sweep && dTheta < 0 { dTheta += 2 * .pi }

        let segments = max(1, Int(ceil(abs(dTheta) / (.pi / 2.0))))
        let delta = dTheta / Double(segments)
        let t = (4.0 / 3.0) * tan(delta / 4.0)

        for seg in 0..<segments {
            let a1 = theta1 + Double(seg) * delta
            let a2 = a1 + delta
            let cos1 = cos(a1), sin1 = sin(a1)
            let cos2 = cos(a2), sin2 = sin(a2)

            let e1x = cos1 - t * sin1
            let e1y = sin1 + t * cos1
            let e2x = cos2 + t * sin2
            let e2y = sin2 - t * cos2

            func mapPt(_ ex: Double, _ ey: Double) -> CGPoint {
                let x = cx + cosPhi * rx * ex - sinPhi * ry * ey
                let y = cy + sinPhi * rx * ex + cosPhi * ry * ey
                return CGPoint(x: x, y: y)
            }

            path.addCurve(to: mapPt(cos2, sin2), control1: mapPt(e1x, e1y), control2: mapPt(e2x, e2y))
        }
    }
}
