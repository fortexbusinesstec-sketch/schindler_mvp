import PhotosUI
import SwiftData
import SwiftUI
import UIKit

/// One work-order task as a native inset-grouped `Section` (compact HIG layout).
struct TaskFormView: View {
  @Bindable var order: LocalWorkOrder
  let task: LocalTask
  var stepNumber: Int = 1
  let isReadOnly: Bool
  let executionStore: ExecutionStore
  let uploadPipeline: UploadPipeline
  var onChanged: () -> Void = {}

  @State private var textValue = ""
  @State private var numberValue = ""
  @State private var boolValue = false
  @State private var didChooseBool = false
  @State private var selectedChoice: String?
  @State private var notes = ""
  @State private var photoItem: PhotosPickerItem?
  @State private var isSaving = false
  @State private var isUploadingPhoto = false
  @State private var message: String?
  @State private var didLoadExisting = false
  @State private var savedNotesSnapshot = ""
  @State private var savedResponseSnapshot = ""
  @State private var debounceSaveTask: Task<Void, Never>?
  @State private var suppressAutoSave = false

  private var options: [String] { OrderPresentation.taskOptions(task) }

  private var hasSavedResponse: Bool {
    OrderPresentation.latestResponse(for: task, on: order) != nil
  }

  private var hasPhoto: Bool {
    order.attachments.contains(where: { $0.workOrderTaskId == task.id })
      || order.uploads.contains(where: {
        $0.taskId == task.id && $0.kind.lowercased() == "photo"
      })
  }

  private var isComplete: Bool {
    guard hasSavedResponse else { return false }
    if task.requiresPhoto { return hasPhoto }
    return true
  }

  private var statusTitle: String {
    if isComplete { return "Completada" }
    if hasSavedResponse, task.requiresPhoto, !hasPhoto { return "Falta foto" }
    if hasSavedResponse { return "Guardada" }
    return "Pendiente"
  }

  var body: some View {
    Section {
      if isReadOnly {
        readOnlyRows
      } else {
        editableRows
      }

      if let message {
        Text(message)
          .font(.footnote)
          .foregroundStyle(messageIsError ? SchindlerTheme.brandRedAdaptive : .secondary)
          .accessibilityLabel(message)
      }
    } header: {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Text("\(stepNumber).")
          .font(.subheadline.weight(.bold))
          .foregroundStyle(isComplete ? Color(uiColor: .systemGreen) : SchindlerTheme.brandRedAdaptive)
          .monospacedDigit()

        Text(task.title)
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(.primary)
          .textCase(nil)

        Spacer(minLength: 8)

        Image(systemName: isComplete ? "checkmark.circle.fill" : "circle")
          .imageScale(.medium)
          .foregroundStyle(isComplete ? Color(uiColor: .systemGreen) : Color(uiColor: .tertiaryLabel))
      }
      .accessibilityElement(children: .combine)
      .accessibilityLabel("Paso \(stepNumber). \(task.title). \(statusTitle)")
    } footer: {
      Text(footerText)
        .font(.caption)
        .foregroundStyle(.secondary)
        .textCase(nil)
    }
    .sensoryFeedback(.success, trigger: isComplete)
    .sensoryFeedback(.impact(weight: .light), trigger: didChooseBool)
    .animation(.smooth(duration: 0.25), value: isComplete)
    .onAppear { loadExistingIfNeeded() }
    .onChange(of: textValue) { _, _ in scheduleDebouncedSave() }
    .onChange(of: numberValue) { _, _ in scheduleDebouncedSave() }
    .onChange(of: notes) { _, _ in scheduleDebouncedSave() }
    .onChange(of: photoItem) { _, item in
      guard let item else { return }
      Task { await uploadPickedPhoto(item) }
    }
    .onDisappear {
      debounceSaveTask?.cancel()
      Task { await saveIfDirty(immediate: true) }
    }
  }

  private var footerText: String {
    var parts = [statusTitle]
    if task.required { parts.append("Obligatoria") }
    if task.requiresPhoto {
      parts.append(hasPhoto ? "Foto OK" : "Requiere foto")
    }
    return parts.joined(separator: " · ")
  }

  @ViewBuilder
  private var readOnlyRows: some View {
    LabeledContent(promptTitle) {
      Text(existingResponseSummary)
        .multilineTextAlignment(.trailing)
    }

    if !notes.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      LabeledContent("Notas") {
        Text(notes)
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.trailing)
      }
    }

    if task.requiresPhoto {
      Label(
        hasPhoto ? "Foto adjuntada" : "Sin foto",
        systemImage: hasPhoto ? "checkmark.circle.fill" : "camera"
      )
      .foregroundStyle(hasPhoto ? Color(uiColor: .systemGreen) : .secondary)
    }
  }

  @ViewBuilder
  private var editableRows: some View {
    responseControl
      .disabled(isSaving)

    TextField("Notas (opcional)", text: $notes, axis: .vertical)
      .lineLimit(1...3)
      .disabled(isSaving)

    if task.requiresPhoto {
      photoRow
    }

    if isSaving {
      HStack(spacing: 8) {
        ProgressView()
          .controlSize(.small)
        Text("Guardando…")
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
    }
  }

  @ViewBuilder
  private var responseControl: some View {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      VStack(alignment: .leading, spacing: 8) {
        Text(promptTitle)
          .font(.subheadline)
          .foregroundStyle(.secondary)
        Picker(promptTitle, selection: boolSelection) {
          Text("Sí").tag(Optional.some(true))
          Text("No").tag(Optional.some(false))
        }
        .pickerStyle(.segmented)
        .labelsHidden()
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(promptTitle)

    case "NUMBER":
      HStack {
        Text(promptTitle)
        Spacer(minLength: 12)
        TextField("0", text: $numberValue)
          .keyboardType(.decimalPad)
          .multilineTextAlignment(.trailing)
          .font(.body.monospacedDigit())
          .frame(maxWidth: 120)
      }
      .frame(minHeight: SchindlerTheme.minTap)
      .accessibilityLabel(promptTitle)

    case "SINGLE_CHOICE":
      if options.isEmpty {
        Text("Sin opciones")
          .foregroundStyle(.secondary)
      } else {
        Picker(promptTitle, selection: choiceSelection) {
          Text("Seleccionar").tag(String?.none)
          ForEach(options, id: \.self) { option in
            Text(option).tag(Optional(option))
          }
        }
      }

    default:
      TextField(promptTitle, text: $textValue, axis: .vertical)
        .lineLimit(1...4)
        .accessibilityLabel(promptTitle)
    }
  }

  private var photoRow: some View {
    let photoAttached = hasPhoto
    let uploading = isUploadingPhoto
    return PhotosPicker(selection: $photoItem, matching: .images, photoLibrary: .shared()) {
      HStack {
        Label(
          photoAttached ? "Cambiar foto" : "Agregar foto",
          systemImage: photoAttached ? "photo" : "camera"
        )
        .foregroundStyle(SchindlerTheme.brandRed)
        Spacer()
        if uploading {
          ProgressView()
        } else if photoAttached {
          Image(systemName: "checkmark.circle.fill")
            .foregroundStyle(Color(uiColor: .systemGreen))
        }
      }
      .frame(minHeight: SchindlerTheme.minTap)
      .contentShape(Rectangle())
    }
    .disabled(uploading || isReadOnly)
    .accessibilityLabel(photoAttached ? "Cambiar foto" : "Agregar foto")
  }

  private var promptTitle: String {
    switch task.responseType.uppercased() {
    case "BOOLEAN": return "¿Cumple?"
    case "NUMBER": return "Valor"
    case "SINGLE_CHOICE": return "Opción"
    case "TEXT": return "Respuesta"
    default: return "Respuesta"
    }
  }

  private var boolSelection: Binding<Bool?> {
    Binding(
      get: { didChooseBool ? boolValue : nil },
      set: { newValue in
        guard let newValue else { return }
        didChooseBool = true
        boolValue = newValue
        Task { await saveIfDirty(immediate: true) }
      }
    )
  }

  private var choiceSelection: Binding<String?> {
    Binding(
      get: { selectedChoice },
      set: { newValue in
        selectedChoice = newValue
        Task { await saveIfDirty(immediate: true) }
      }
    )
  }

  private var notesDirty: Bool {
    notes.trimmingCharacters(in: .whitespacesAndNewlines) != savedNotesSnapshot
  }

  private var responseDirty: Bool {
    currentResponseFingerprint != savedResponseSnapshot
  }

  private var currentResponseFingerprint: String {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      guard didChooseBool else { return "" }
      return boolValue ? "true" : "false"
    case "NUMBER":
      return numberValue.trimmingCharacters(in: .whitespacesAndNewlines)
    case "SINGLE_CHOICE":
      return selectedChoice ?? ""
    default:
      return textValue.trimmingCharacters(in: .whitespacesAndNewlines)
    }
  }

  private var canSave: Bool {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      return didChooseBool || hasSavedResponse
    case "NUMBER":
      return Double(numberValue.replacingOccurrences(of: ",", with: ".")) != nil
    case "SINGLE_CHOICE":
      return selectedChoice != nil
    default:
      return !textValue.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
  }

  private var messageIsError: Bool {
    message?.localizedCaseInsensitiveContains("no se pudo") == true
      || message?.localizedCaseInsensitiveContains("inválid") == true
  }

  private var existingResponseSummary: String {
    guard let response = OrderPresentation.latestResponse(for: task, on: order) else {
      return "Sin respuesta"
    }
    let json = response.responseJSON.trimmingCharacters(in: .whitespacesAndNewlines)
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      return json == "true" ? "Sí" : "No"
    default:
      if let data = json.data(using: .utf8),
         let decoded = try? JSONDecoder().decode(String.self, from: data)
      {
        return decoded
      }
      if json.hasPrefix("\""), json.hasSuffix("\"") {
        return String(json.dropFirst().dropLast())
      }
      return json
    }
  }

  private func loadExistingIfNeeded() {
    guard !didLoadExisting else { return }
    didLoadExisting = true
    suppressAutoSave = true
    debounceSaveTask?.cancel()
    guard let response = OrderPresentation.latestResponse(for: task, on: order) else {
      savedNotesSnapshot = ""
      savedResponseSnapshot = ""
      Task { @MainActor in
        try? await Task.sleep(for: .milliseconds(100))
        suppressAutoSave = false
      }
      return
    }
    notes = response.notes ?? ""
    savedNotesSnapshot = notes.trimmingCharacters(in: .whitespacesAndNewlines)
    let json = response.responseJSON.trimmingCharacters(in: .whitespacesAndNewlines)
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      boolValue = json == "true"
      didChooseBool = true
    case "NUMBER":
      if let data = json.data(using: .utf8),
         let value = try? JSONDecoder().decode(Double.self, from: data)
      {
        numberValue = String(value)
      } else {
        numberValue = json
      }
    case "SINGLE_CHOICE":
      if let data = json.data(using: .utf8),
         let value = try? JSONDecoder().decode(String.self, from: data)
      {
        selectedChoice = value
      } else if json.hasPrefix("\""), json.hasSuffix("\"") {
        selectedChoice = String(json.dropFirst().dropLast())
      }
    default:
      if let data = json.data(using: .utf8),
         let value = try? JSONDecoder().decode(String.self, from: data)
      {
        textValue = value
      } else if json.hasPrefix("\""), json.hasSuffix("\"") {
        textValue = String(json.dropFirst().dropLast())
      } else {
        textValue = json
      }
    }
    savedResponseSnapshot = currentResponseFingerprint
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(100))
      suppressAutoSave = false
    }
  }

  private func scheduleDebouncedSave() {
    guard !suppressAutoSave, !isReadOnly else { return }
    debounceSaveTask?.cancel()
    debounceSaveTask = Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(700))
      guard !Task.isCancelled else { return }
      await saveIfDirty(immediate: true)
    }
  }

  @MainActor
  private func saveIfDirty(immediate: Bool) async {
    guard !isReadOnly else { return }
    guard canSave else { return }
    guard responseDirty || notesDirty else { return }
    if !immediate {
      scheduleDebouncedSave()
      return
    }
    await saveResponse()
  }

  @MainActor
  private func saveResponse() async {
    guard canSave else { return }
    if messageIsError == false {
      message = nil
    }
    isSaving = true
    defer { isSaving = false }
    do {
      let response = try buildResponseValue()
      let trimmedNotes = notes.trimmingCharacters(in: .whitespacesAndNewlines)
      try executionStore.enqueueResponse(
        order: order,
        task: task,
        response: response,
        notes: trimmedNotes.isEmpty ? nil : trimmedNotes
      )
      savedNotesSnapshot = trimmedNotes
      savedResponseSnapshot = currentResponseFingerprint
      if task.requiresPhoto && !hasPhoto {
        message = "Agrega la foto para completar este paso."
      } else if messageIsError == false {
        message = nil
      }
      onChanged()
    } catch {
      message = "No se pudo guardar la respuesta."
    }
  }

  private func buildResponseValue() throws -> JSONValue {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      guard didChooseBool || hasSavedResponse else { throw TaskFormError.missingChoice }
      return .bool(boolValue)
    case "NUMBER":
      let normalized = numberValue.replacingOccurrences(of: ",", with: ".")
      guard let value = Double(normalized) else {
        throw TaskFormError.invalidNumber
      }
      return .number(value)
    case "SINGLE_CHOICE":
      guard let selectedChoice else { throw TaskFormError.missingChoice }
      return .string(selectedChoice)
    default:
      let trimmed = textValue.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !trimmed.isEmpty else { throw TaskFormError.emptyText }
      return .string(trimmed)
    }
  }

  @MainActor
  private func uploadPickedPhoto(_ item: PhotosPickerItem) async {
    message = nil
    isUploadingPhoto = true
    defer {
      isUploadingPhoto = false
      photoItem = nil
    }
    do {
      guard let data = try await item.loadTransferable(type: Data.self) else {
        message = "No se pudo leer la foto."
        return
      }
      let category = task.photoCategory
      _ = try await uploadPipeline.uploadPhoto(
        order: order,
        taskId: task.id,
        category: category,
        imageData: data
      )
      message = nil
      onChanged()
    } catch {
      message = "No se pudo subir la foto. Verifica la conexión e intenta de nuevo."
    }
  }
}

private enum TaskFormError: Error {
  case invalidNumber
  case missingChoice
  case emptyText
}
