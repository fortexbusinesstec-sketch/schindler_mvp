import PhotosUI
import SwiftData
import SwiftUI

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

  private var statusColor: Color {
    if isComplete { return SchindlerTheme.success }
    if hasSavedResponse, task.requiresPhoto, !hasPhoto { return SchindlerTheme.brandRed }
    if hasSavedResponse { return SchindlerTheme.pending }
    return SchindlerTheme.pending
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      header

      if isReadOnly {
        readOnlyBody
      } else {
        editableBody
      }

      if let message {
        Text(message)
          .font(.footnote)
          .foregroundStyle(messageIsError ? SchindlerTheme.brandRed : SchindlerTheme.secondaryLabel)
          .accessibilityLabel(message)
      }
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(SchindlerTheme.card)
    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: 12, style: .continuous)
        .stroke(isComplete ? SchindlerTheme.success.opacity(0.35) : SchindlerTheme.border, lineWidth: 1)
    )
    .onAppear { loadExistingIfNeeded() }
    .onChange(of: photoItem) { _, item in
      guard let item else { return }
      Task { await uploadPickedPhoto(item) }
    }
  }

  private var header: some View {
    HStack(alignment: .top, spacing: 12) {
      Text("\(stepNumber)")
        .font(.subheadline.weight(.bold))
        .foregroundStyle(.white)
        .frame(width: 28, height: 28)
        .background(isComplete ? SchindlerTheme.success : SchindlerTheme.brandRed)
        .clipShape(Circle())
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 6) {
        Text(task.title)
          .font(.body.weight(.semibold))
          .foregroundStyle(SchindlerTheme.label)
          .fixedSize(horizontal: false, vertical: true)

        HStack(spacing: 8) {
          statusChip
          if task.required {
            Text("Obligatoria")
              .font(.caption.weight(.semibold))
              .foregroundStyle(SchindlerTheme.brandRed)
          }
          if task.requiresPhoto {
            Label("Requiere foto", systemImage: "camera.fill")
              .font(.caption)
              .foregroundStyle(SchindlerTheme.secondaryLabel)
              .labelStyle(.titleAndIcon)
          }
        }
      }
      Spacer(minLength: 0)
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel("Paso \(stepNumber). \(task.title). \(statusTitle)")
  }

  private var statusChip: some View {
    Text(statusTitle)
      .font(.caption.weight(.semibold))
      .foregroundStyle(statusColor)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
      .background(statusColor.opacity(0.12))
      .clipShape(Capsule())
  }

  @ViewBuilder
  private var readOnlyBody: some View {
    labeledBlock(title: "Respuesta") {
      Text(existingResponseSummary)
        .font(.body)
        .foregroundStyle(SchindlerTheme.label)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(SchindlerTheme.canvas)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
    if task.requiresPhoto {
      Label(hasPhoto ? "Foto adjuntada" : "Sin foto", systemImage: hasPhoto ? "checkmark.circle.fill" : "camera")
        .foregroundStyle(hasPhoto ? SchindlerTheme.success : SchindlerTheme.secondaryLabel)
        .frame(minHeight: SchindlerTheme.minTap)
    }
  }

  @ViewBuilder
  private var editableBody: some View {
    labeledBlock(title: promptTitle) {
      control
        .disabled(isSaving)
    }

    labeledBlock(title: "Notas (opcional)") {
      TextField("Escribe una nota…", text: $notes, axis: .vertical)
        .lineLimit(2...4)
        .padding(12)
        .frame(minHeight: SchindlerTheme.minTap, alignment: .topLeading)
        .background(SchindlerTheme.canvas)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    Button {
      Task { await saveResponse() }
    } label: {
      HStack(spacing: 8) {
        if isSaving {
          ProgressView()
            .tint(.white)
        }
        Text(hasSavedResponse ? "Actualizar respuesta" : "Guardar respuesta")
          .fontWeight(.semibold)
      }
      .frame(maxWidth: .infinity)
      .frame(minHeight: SchindlerTheme.minTap)
    }
    .buttonStyle(.borderedProminent)
    .tint(SchindlerTheme.brandRed)
    .disabled(isSaving || !canSave)
    .accessibilityHint("Guarda la respuesta de este paso")

    if task.requiresPhoto {
      photoRow
    }
  }

  private var promptTitle: String {
    switch task.responseType.uppercased() {
    case "BOOLEAN": return "¿Cumple?"
    case "NUMBER": return "Valor numérico"
    case "SINGLE_CHOICE": return "Elige una opción"
    case "TEXT": return "Tu respuesta"
    default: return "Respuesta"
    }
  }

  @ViewBuilder
  private var control: some View {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      HStack(spacing: 10) {
        boolChoiceButton(title: "Sí", value: true)
        boolChoiceButton(title: "No", value: false)
      }
      .frame(minHeight: SchindlerTheme.minTap)
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Respuesta Sí o No")

    case "NUMBER":
      TextField("0", text: $numberValue)
        .keyboardType(.decimalPad)
        .padding(12)
        .frame(minHeight: SchindlerTheme.minTap)
        .background(SchindlerTheme.canvas)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityLabel("Valor numérico")

    case "SINGLE_CHOICE":
      Picker("Opción", selection: $selectedChoice) {
        Text("Seleccionar…").tag(String?.none)
        ForEach(options, id: \.self) { option in
          Text(option).tag(Optional(option))
        }
      }
      .pickerStyle(.menu)
      .frame(maxWidth: .infinity, minHeight: SchindlerTheme.minTap, alignment: .leading)
      .padding(.horizontal, 12)
      .background(SchindlerTheme.canvas)
      .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

    default:
      TextField("Describe lo observado…", text: $textValue, axis: .vertical)
        .lineLimit(3...6)
        .padding(12)
        .frame(minHeight: SchindlerTheme.minTap * 1.5, alignment: .topLeading)
        .background(SchindlerTheme.canvas)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityLabel("Respuesta de texto")
    }
  }

  private var photoRow: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(hasPhoto ? "Foto de evidencia" : "Foto obligatoria")
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(SchindlerTheme.label)

      HStack(spacing: 12) {
        PhotosPicker(selection: $photoItem, matching: .images, photoLibrary: .shared()) {
          Label(
            hasPhoto ? "Cambiar foto" : "Agregar foto",
            systemImage: "camera.fill"
          )
          .fontWeight(.semibold)
          .frame(maxWidth: .infinity)
          .frame(minHeight: SchindlerTheme.minTap)
        }
        .buttonStyle(.bordered)
        .tint(SchindlerTheme.brandRed)
        .disabled(isUploadingPhoto || isReadOnly)

        if isUploadingPhoto {
          ProgressView()
            .frame(width: SchindlerTheme.minTap, height: SchindlerTheme.minTap)
        } else if hasPhoto {
          Image(systemName: "checkmark.circle.fill")
            .font(.title2)
            .foregroundStyle(SchindlerTheme.success)
            .accessibilityLabel("Foto adjuntada")
        }
      }
    }
  }

  private func boolChoiceButton(title: String, value: Bool) -> some View {
    let isSelected = didChooseBool && boolValue == value
    return Button {
      didChooseBool = true
      boolValue = value
    } label: {
      Text(title)
        .font(.body.weight(.semibold))
        .frame(maxWidth: .infinity)
        .frame(minHeight: SchindlerTheme.minTap)
        .foregroundStyle(isSelected ? Color.white : SchindlerTheme.label)
        .background(isSelected ? SchindlerTheme.brandRed : SchindlerTheme.canvas)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(
          RoundedRectangle(cornerRadius: 10, style: .continuous)
            .stroke(isSelected ? SchindlerTheme.brandRed : SchindlerTheme.border, lineWidth: 1)
        )
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isSelected ? .isSelected : [])
    .accessibilityLabel(title)
  }

  private func labeledBlock<Content: View>(title: String, @ViewBuilder content: () -> Content) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(SchindlerTheme.label)
      content()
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
    guard let response = OrderPresentation.latestResponse(for: task, on: order) else { return }
    notes = response.notes ?? ""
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
  }

  @MainActor
  private func saveResponse() async {
    message = nil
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
      message = task.requiresPhoto && !hasPhoto
        ? "Respuesta guardada. Ahora agrega la foto."
        : "Respuesta guardada."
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
      let category = task.photoCategory ?? "EVIDENCE"
      _ = try await uploadPipeline.uploadPhoto(
        order: order,
        taskId: task.id,
        category: category,
        imageData: data
      )
      message = "Foto adjuntada."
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
