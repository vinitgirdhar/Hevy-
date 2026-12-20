import SwiftUI
import UIKit

public struct AISheetView: View {
    @Environment(AppStore.self) private var store
    @Environment(NavigationRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    public let palette: AppPalette

    private enum Intent: String, CaseIterable, Identifiable {
        case analysis, plateau, progress, plan, recovery, custom

        var id: String { rawValue }

        var title: String {
            switch self {
            case .analysis: "Full analysis"
            case .plateau: "Break a plateau"
            case .progress: "Progress faster"
            case .plan: "New plan"
            case .recovery: "Recovery check"
            case .custom: "Ask your own"
            }
        }

        var icon: String {
            switch self {
            case .analysis: "chart.bar.xaxis"
            case .plateau: "bolt.fill"
            case .progress: "arrow.up.right"
            case .plan: "wand.and.sparkles"
            case .recovery: "heart.text.square.fill"
            case .custom: "text.bubble.fill"
            }
        }

        var askText: String {
            switch self {
            case .analysis:
                return DataExporter.defaultAIAsk
            case .plateau:
                return "Find any stalled lifts or weak points in my log, explain why they stalled, and build a revised program that breaks through them."
            case .progress:
                return "Review my rep ranges, exercise selection and progression speed, and tell me the highest-leverage changes to progress faster."
            case .plan:
                return "Design a fresh weekly training program tailored to my profile, recent volume, weak points and recovery."
            case .recovery:
                return "Audit my muscle recovery balance, weekly set volume per muscle group, and fatigue accumulation. Flag anything over- or under-trained."
            case .custom:
                return ""
            }
        }

        var expectsPlanBlock: Bool {
            self == .plan || self == .plateau
        }
    }

    @State private var intent: Intent = .analysis
    @State private var customQuestion: String = ""
    @State private var days: Int = 30
    @State private var showPreview: Bool = false
    @State private var initialized: Bool = false

    private var builtPrompt: String {
        let baseAsk = intent == .custom ? customQuestion.trimmingCharacters(in: .whitespacesAndNewlines) : intent.askText
        let askWithFmt = intent.expectsPlanBlock ? "\(baseAsk)\n\n\(PlanImportService.planFormatInstructions)" : baseAsk
        return DataExporter.buildAIPrompt(data: store.appDataSnapshot(), days: days, ask: askWithFmt)
    }

    public var body: some View {
        let prompt = builtPrompt

        NavigationStack {
            ZStack {
                BackdropBackgroundView(palette: palette)

                ScrollView {
                    VStack(alignment: .leading, spacing: 16.2) {
                        if PlanImportService.isAwaitingPlan() {
                            Button {
                                Haptics.tap()
                                dismiss()
                                Task {
                                    try? await Task.sleep(nanoseconds: 250_000_000)
                                    router.present(.planPaste)
                                }
                            } label: {
                                HStack(spacing: 10.8) {
                                    SettingsTileIcon(systemName: "wand.and.sparkles", color: palette.accentColor, foreground: palette.onAccent, size: 32.4)
                                    VStack(alignment: .leading, spacing: 1.8) {
                                        Text("Got your plan from the AI?")
                                            .font(.system(size: 14.4, weight: .bold))
                                            .foregroundStyle(palette.text)
                                        Text("Tap to paste it and build the workouts")
                                            .font(.system(size: 11.7))
                                            .foregroundStyle(palette.text2)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .foregroundStyle(palette.accentText)
                                }
                                .hevyCard(palette)
                            }
                            .buttonStyle(.plain)
                        }

                        Text("What do you want?")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.text2)

                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 9), GridItem(.flexible(), spacing: 9)], spacing: 9) {
                            ForEach(Intent.allCases) { item in
                                let on = intent == item
                                Button {
                                    Haptics.tick()
                                    intent = item
                                } label: {
                                    VStack(alignment: .leading, spacing: 7.2) {
                                        Image(systemName: item.icon)
                                            .font(.system(size: 16.2, weight: .bold))
                                            .foregroundStyle(on ? palette.onAccent : palette.accentText)
                                        Text(item.title)
                                            .font(.system(size: 13.5, weight: .bold))
                                            .foregroundStyle(on ? palette.onAccent : palette.text)
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(12.6)
                                    .background(
                                        RoundedRectangle(cornerRadius: 16.2, style: .continuous)
                                            .fill(on ? palette.accentColor : palette.surface)
                                    )
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 16.2, style: .continuous)
                                            .strokeBorder(on ? Color.clear : palette.sep, lineWidth: 0.5)
                                    )
                                }
                                .buttonStyle(.plain)
                            }
                        }

                        if intent == .custom {
                            TextEditor(text: $customQuestion)
                                .frame(minHeight: 81)
                                .scrollContentBackground(.hidden)
                                .padding(10.8)
                                .background(RoundedRectangle(cornerRadius: 14.4, style: .continuous).fill(palette.surface))
                                .overlay(RoundedRectangle(cornerRadius: 14.4, style: .continuous).strokeBorder(palette.sep, lineWidth: 0.5))
                                .onChange(of: customQuestion) { _, v in
                                    if v.count > 500 { customQuestion = String(v.prefix(500)) }
                                }
                        }

                        Text("Data to include")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.text2)

                        SegmentedGlassPicker(
                            options: [(7, "Last 7 days"), (30, "30 days"), (90, "90 days")],
                            selection: $days,
                            palette: palette
                        )

                        VStack(spacing: 9) {
                            AccentPillButton(title: "Open in ChatGPT", systemImage: "arrow.up.right.square.fill", palette: palette) {
                                launch(.chatgpt, prompt: prompt)
                            }

                            Button {
                                launch(.claude, prompt: prompt)
                            } label: {
                                HStack(spacing: 7.2) {
                                    Image(systemName: "sparkles")
                                        .font(.system(size: 14.4, weight: .bold))
                                    Text("Open in Claude")
                                        .font(.system(size: 15.3, weight: .bold))
                                }
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity)
                                .frame(height: 46.8)
                                .background(Capsule().fill(Color(hex: "#d97757")))
                            }
                            .buttonStyle(.plain)

                            Button {
                                if intent == .custom && customQuestion.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                                    store.showToast("Type your question first")
                                    return
                                }
                                if intent.expectsPlanBlock { PlanImportService.awaitPlan() }
                                UIPasteboard.general.string = prompt
                                Haptics.success()
                                store.showToast("Copied to clipboard")
                            } label: {
                                Text("Copy only")
                                    .font(.system(size: 14.4, weight: .semibold))
                                    .foregroundStyle(palette.text)
                                    .frame(maxWidth: .infinity)
                                    .frame(height: 43.2)
                                    .hevySolid(palette, in: .capsule, fill: palette.surface2)
                            }
                            .buttonStyle(.plain)
                        }

                        if intent.expectsPlanBlock {
                            Text("Copy the AI’s reply and come back: HEVY asks you to paste it and builds the workouts.")
                                .font(.system(size: 11.7))
                                .foregroundStyle(palette.text2)
                        }

                        DisclosureGroup("Preview prompt (\(prompt.count) chars)", isExpanded: $showPreview) {
                            Text(prompt)
                                .font(.system(size: 10.8, design: .monospaced))
                                .foregroundStyle(palette.text2)
                                .textSelection(.enabled)
                                .padding(.top, 7.2)
                        }
                        .font(.system(size: 12.6, weight: .semibold))
                        .foregroundStyle(palette.text)
                        .tint(palette.accentText)
                        .hevyCard(palette)
                    }
                    .padding(16)
                }
            }
            .navigationTitle("AI Coach")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                if PlanImportService.isAwaitingPlan() {
                    intent = .plan
                }
            }
        }
    }

    private func launch(_ target: DataExporter.AITarget, prompt: String) {
        if intent == .custom && customQuestion.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            store.showToast("Type your question first")
            return
        }
        if intent.expectsPlanBlock {
            PlanImportService.awaitPlan()
        }
        Haptics.tap()
        let prefilled = DataExporter.sendToAI(target: target, prompt: prompt)
        store.showToast(prefilled ? "Opening chat with your log…" : "Log copied — paste it into the chat")
    }
}
