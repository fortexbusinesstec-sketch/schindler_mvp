import SwiftData
import SwiftUI

struct WorkOrderDetailView: View {
  @Environment(AppModel.self) private var appModel
  @Bindable var order: LocalWorkOrder

  @State private var isStarting = false
  @State private var isFinalizing = false
  @State private var isSavingSignature = false
  @State private var showJustificationSheet = false
  @State private var justificationText = ""
  @State private var errorMessage: String?
  @State private var validationIssues: [ExecutionValidationIssue] = []
  @State private var signerName = ""
  @State private var signerTitle = ""
  @State private var signatureStrokes: [[CGPoint]] = []
  @State private var signatureSaved = false

  private var isReadOnly: Bool { OrderPresentation.isReadOnly(order) }
  private var isStarted: Bool { OrderPresentation.isStarted(order) }
  private var sortedTasks: [LocalTask] { OrderPresentation.sortedTasks(from: order) }

  var body: some View {
    List {
      if OrderPresentation.needsAdministrativeReview(order) {
        Section {
          Text(OrderPresentation.administrativeReviewMessage)
            .font(.body)
            .foregroundStyle(.primary)
            .accessibilityIdentifier("administrativeReviewNotice")
        }
      }

      headerSection
      if let risks = OrderPresentation.risksText(from: order) {
        Section("Riesgos") {
          Text(risks)
            .font(.body)
        }
      }
      if let instructions = OrderPresentation.instructionsText(from: order) {
        Section("Instrucciones") {
          Text(instructions)
            .font(.body)
        }
      }

      if !isStarted && !isReadOnly {
        startSection
      }

      if isStarted {
        if sortedTasks.isEmpty {
          Section("Tareas") {
            Text("Sin tareas en esta OT.")
              .foregroundStyle(.secondary)
          }
        } else {
          Section {
            HStack {
              Text("Progreso")
              Spacer()
              Text("\(answeredTaskCount)/\(sortedTasks.count)")
                .foregroundStyle(.secondary)
                .monospacedDigit()
            }
            .accessibilityLabel("\(answeredTaskCount) de \(sortedTasks.count) tareas respondidas")
          } header: {
            Text("Tareas")
              .textCase(nil)
          }

          ForEach(Array(sortedTasks.enumerated()), id: \.element.id) { index, task in
            TaskFormView(
              order: order,
              task: task,
              stepNumber: index + 1,
              isReadOnly: isReadOnly,
              executionStore: appModel.executionStore,
              uploadPipeline: appModel.uploadPipeline,
              onChanged: { appModel.refreshPendingCount() }
            )
          }
        }

        Section {
          MaterialsEditor(
            order: order,
            isReadOnly: isReadOnly,
            executionStore: appModel.executionStore,
            onChanged: { appModel.refreshPendingCount() }
          )
        } header: {
          Text("Anotaciones de repuestos")
            .textCase(nil)
        } footer: {
          Text("Solo anota lo usado en campo. Detalle SAP lo completa oficina si hace falta.")
            .textCase(nil)
        }

        if !isReadOnly || signatureSaved || hasExistingSignature {
          signatureSection
        }

        summarySection

        if !isReadOnly {
          finalizeSection
        }
      }

      if let errorMessage {
        Section {
          Text(errorMessage)
            .font(.footnote)
            .foregroundStyle(.red)
            .accessibilityIdentifier("workOrderError")
        }
      }

      if !validationIssues.isEmpty {
        Section("Pendiente para finalizar") {
          ForEach(Array(validationIssues.enumerated()), id: \.offset) { _, issue in
            Text(issue.message)
              .font(.footnote)
              .foregroundStyle(.secondary)
          }
        }
      }
    }
    .listStyle(.insetGrouped)
    .scrollContentBackground(.hidden)
    .background(SchindlerTheme.canvas)
    .navigationTitle(OrderPresentation.clientName(from: order))
    .navigationBarTitleDisplayMode(.inline)
    .sheet(isPresented: $showJustificationSheet) {
      justificationSheet
    }
    .onAppear {
      validationIssues = appModel.executionStore.validateCompletion(order)
      signatureSaved = hasExistingSignature
    }
  }

  private var headerSection: some View {
    Section {
      LabeledContent {
        StatusBadgeView(
          title: statusDisplay,
          color: SchindlerTheme.statusColor(for: order.status),
          iconName: SchindlerTheme.statusIcon(for: order.status)
        )
      } label: {
        Label("Estado", systemImage: "flag.fill")
      }
      LabeledContent {
        Text(OrderPresentation.formattedVisit(order.visitDateTime))
      } label: {
        Label("Visita", systemImage: "calendar")
      }
      LabeledContent {
        Text(OrderPresentation.clientName(from: order))
      } label: {
        Label("Cliente", systemImage: "building.2")
      }
      LabeledContent {
        Text(OrderPresentation.address(from: order))
      } label: {
        Label("Dirección", systemImage: "mappin.and.ellipse")
      }
      LabeledContent {
        Text(OrderPresentation.equipmentCode(from: order))
      } label: {
        Label("Equipo", systemImage: "gearshape.2")
      }
      if let component = OrderPresentation.componentName(from: order) {
        LabeledContent {
          Text(component)
        } label: {
          Label("Componente", systemImage: "cube")
        }
      }
      if let sap = OrderPresentation.componentSAP(from: order) {
        LabeledContent {
          Text(sap)
        } label: {
          Label("SAP", systemImage: "number")
        }
      }
      LabeledContent {
        Text(order.workOrderType)
      } label: {
        Label("Tipo", systemImage: "wrench.and.screwdriver")
      }
      if order.pendingCount > 0 {
        LabeledContent {
          Text("\(order.pendingCount)")
            .foregroundStyle(SchindlerTheme.brandRedAdaptive)
            .fontWeight(.semibold)
        } label: {
          Label("Pendientes", systemImage: "arrow.up.circle")
        }
      }
    } header: {
      Text("Detalle")
        .textCase(nil)
    }
  }

  private var startSection: some View {
    Section {
      Button {
        Task { await startOrder() }
      } label: {
        HStack {
          Label("Iniciar OT", systemImage: "play.circle.fill")
            .fontWeight(.bold)
          Spacer()
          if isStarting {
            ProgressView()
          }
        }
        .frame(maxWidth: .infinity, minHeight: SchindlerTheme.minTap, alignment: .leading)
      }
      .tint(SchindlerTheme.brandRedAdaptive)
      .disabled(isStarting)
      .accessibilityLabel("Iniciar orden de trabajo")
    }
  }

  private var signatureSection: some View {
    Section("Firma del responsable") {
      if isReadOnly {
        Text(signatureSaved || hasExistingSignature ? "Firma registrada." : "Sin firma.")
          .foregroundStyle(.secondary)
      } else {
        TextField("Nombre del firmante", text: $signerName)
          .textContentType(.name)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Cargo (opcional)", text: $signerTitle)
          .frame(minHeight: SchindlerTheme.minTap)

        SignaturePadView(strokes: $signatureStrokes)
          .frame(height: 160)

        HStack {
          Button("Borrar firma") {
            signatureStrokes = []
          }
          .frame(minHeight: SchindlerTheme.minTap)
          .disabled(signatureStrokes.isEmpty || signatureSaved || hasExistingSignature)

          Spacer()

          if signatureSaved || hasExistingSignature {
            Text("Firma guardada")
              .font(.subheadline)
              .foregroundStyle(.secondary)
          } else {
            Button {
              Task { await saveSignature() }
            } label: {
              HStack {
                Text("Guardar firma")
                  .fontWeight(.semibold)
                if isSavingSignature {
                  ProgressView()
                }
              }
              .frame(minHeight: SchindlerTheme.minTap)
            }
            .tint(SchindlerTheme.brandRed)
            .disabled(isSavingSignature || signerName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || signatureStrokes.isEmpty)
          }
        }
      }
    }
  }

  private var summarySection: some View {
    Section("Resumen") {
      LabeledContent("Tareas", value: "\(answeredTaskCount)/\(sortedTasks.count)")
      LabeledContent("Anotaciones", value: "\(order.materials.count)")
      LabeledContent(
        "Firma",
        value: (signatureSaved || hasExistingSignature) ? "Sí" : "Pendiente"
      )
      if let local = OrderPresentation.localStatusLabel(order.localExecutionStatus) {
        LabeledContent("Local", value: local)
      }
    }
  }

  private var finalizeSection: some View {
    Section {
      Button {
        Task { await finalizeOrder() }
      } label: {
        HStack {
          Label("Finalizar OT", systemImage: "checkmark.circle.fill")
            .fontWeight(.semibold)
          Spacer()
          if isFinalizing {
            ProgressView()
          }
        }
        .frame(maxWidth: .infinity, minHeight: SchindlerTheme.minTap, alignment: .leading)
      }
      .tint(SchindlerTheme.brandRed)
      .disabled(isFinalizing)
      .accessibilityLabel("Finalizar orden de trabajo")
    }
  }

  private var justificationSheet: some View {
    NavigationStack {
      Form {
        Section {
          Text("No se pudo obtener GPS. Escribe una justificación para iniciar la OT.")
            .font(.body)
          TextField("Justificación", text: $justificationText, axis: .vertical)
            .lineLimit(3...6)
            .frame(minHeight: SchindlerTheme.minTap)
        }
      }
      .navigationTitle("Ubicación")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Cancelar") {
            showJustificationSheet = false
            justificationText = ""
          }
          .frame(minHeight: SchindlerTheme.minTap)
        }
        ToolbarItem(placement: .confirmationAction) {
          Button("Continuar") {
            Task { await startWithJustification() }
          }
          .disabled(justificationText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
          .frame(minHeight: SchindlerTheme.minTap)
        }
      }
    }
    .presentationDetents([.medium])
  }

  private var statusDisplay: String {
    if let local = OrderPresentation.localStatusLabel(order.localExecutionStatus) {
      return "\(OrderPresentation.statusLabel(order.status)) · \(local)"
    }
    return OrderPresentation.statusLabel(order.status)
  }

  private var answeredTaskCount: Int {
    sortedTasks.filter { task in
      OrderPresentation.latestResponse(for: task, on: order) != nil
    }.count
  }

  private var hasExistingSignature: Bool {
    order.uploads.contains { $0.kind.lowercased() == "signature" }
      || order.pendingMutations.contains { $0.type == "SAVE_SIGNATURE" }
  }

  @MainActor
  private func startOrder() async {
    errorMessage = nil
    isStarting = true
    defer { isStarting = false }
    do {
      let fix = try await appModel.locationService.currentFix()
      try appModel.executionStore.enqueueStart(order: order, location: fix.asStartLocation())
      appModel.refreshPendingCount()
      validationIssues = appModel.executionStore.validateCompletion(order)
    } catch {
      showJustificationSheet = true
    }
  }

  @MainActor
  private func startWithJustification() async {
    let text = justificationText.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty else { return }
    errorMessage = nil
    do {
      try appModel.executionStore.enqueueStart(order: order, location: .justification(text))
      showJustificationSheet = false
      justificationText = ""
      appModel.refreshPendingCount()
      validationIssues = appModel.executionStore.validateCompletion(order)
    } catch {
      errorMessage = "No se pudo iniciar la OT con la justificación."
    }
  }

  @MainActor
  private func saveSignature() async {
    errorMessage = nil
    isSavingSignature = true
    defer { isSavingSignature = false }
    guard let png = SignatureRenderer.pngData(strokes: signatureStrokes) else {
      errorMessage = "No se pudo generar la imagen de la firma."
      return
    }
    let title = signerTitle.trimmingCharacters(in: .whitespacesAndNewlines)
    do {
      _ = try await appModel.uploadPipeline.uploadSignature(
        order: order,
        pngData: png,
        signerName: signerName,
        signerTitle: title.isEmpty ? nil : title
      )
      signatureSaved = true
      appModel.refreshPendingCount()
      validationIssues = appModel.executionStore.validateCompletion(order)
    } catch {
      errorMessage = "No se pudo guardar la firma."
    }
  }

  @MainActor
  private func finalizeOrder() async {
    errorMessage = nil
    isFinalizing = true
    defer { isFinalizing = false }
    let issues = appModel.executionStore.validateCompletion(order)
    validationIssues = issues
    guard issues.isEmpty else {
      errorMessage = "Completa los requisitos pendientes antes de finalizar."
      return
    }
    do {
      try appModel.executionStore.enqueueComplete(order: order)
      appModel.refreshPendingCount()
      validationIssues = []
    } catch let ExecutionStoreError.validationFailed(issues) {
      validationIssues = issues
      errorMessage = "Completa los requisitos pendientes antes de finalizar."
    } catch {
      errorMessage = "No se pudo finalizar la OT."
    }
  }
}
