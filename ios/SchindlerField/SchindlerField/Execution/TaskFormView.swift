import PhotosUI
import SwiftData
import SwiftUI

struct TaskFormView: View {
  @Bindable var order: LocalWorkOrder
  let task: LocalTask
  let isReadOnly: Bool
  let executionStore: ExecutionStore
  let uploadPipeline: UploadPipeline
  var onChanged: () -> Void = {}

  @State private var textValue = ""
  @State private var numberValue = ""
  @State private var boolValue = false
  @State private var selectedChoice: String?
  @State private var notes = ""
  @State private var photoItem: PhotosPickerItem?
  @State private var isSaving = false
  @State private var isUploadingPhoto = false
  @State private var message: String?
  @State private var didLoadExisting = false

  private var options: [String] { OrderPresentation.taskOptions(task) }

  private var hasPhoto: Bool {
    order.attachments.contains(where: { $0.workOrderTaskId == task.id })
      || order.uploads.contains(where: {
        $0.taskId == task.id && $0.kind.lowercased() == "photo"
      })
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .firstTextBaseline) {
        Text(task.title)
          .font(.headline)
        if task.required {
          Text("Obligatoria")
            .font(.caption.weight(.semibold))
            .foregroundStyle(SchindlerTheme.brandRed)
        }
      }

      Text(typeLabel)
        .font(.caption)
        .foregroundStyle(.secondary)

      if isReadOnly {
        Text(existingResponseSummary)
          .font(.body)
          .foregroundStyle(.secondary)
        if task.requiresPhoto {
          Text(hasPhoto ? "Foto adjuntada" : "Sin foto")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
      } else {
        control
          .disabled(isSaving)

        TextField("Notas (opcional)", text: $notes, axis: .vertical)
          .lineLimit(2...4)
          .frame(minHeight: SchindlerTheme.minTap)

        Button {
          Task { await saveResponse() }
        } label: {
          HStack {
            Text("Guardar respuesta")
              .fontWeight(.semibold)
            if isSaving {
              ProgressView()
            }
          }
          .frame(maxWidth: .infinity, minHeight: SchindlerTheme.minTap, alignment: .leading)
        }
        .tint(SchindlerTheme.brandRed)
        .disabled(isSaving || !canSave)

        if task.requiresPhoto {
          photoRow
        }
      }

      if let message {
        Text(message)
          .font(.footnote)
          .foregroundStyle(messageIsError ? .red : .secondary)
      }
    }
    .padding(.vertical, 4)
    .onAppear { loadExistingIfNeeded() }
    .onChange(of: photoItem) { _, item in
      guard let item else { return }
      Task { await uploadPickedPhoto(item) }
    }
  }

  @ViewBuilder
  private var control: some View {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      Toggle("Sí / No", isOn: $boolValue)
        .frame(minHeight: SchindlerTheme.minTap)
    case "NUMBER":
      TextField("Número", text: $numberValue)
        .keyboardType(.decimalPad)
        .frame(minHeight: SchindlerTheme.minTap)
        .padding(10)
        .background(SchindlerTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 8))
    case "SINGLE_CHOICE":
      Picker("Opción", selection: $selectedChoice) {
        Text("Seleccionar…").tag(String?.none)
        ForEach(options, id: \.self) { option in
          Text(option).tag(Optional(option))
        }
      }
      .frame(minHeight: SchindlerTheme.minTap)
    default:
      TextField("Respuesta", text: $textValue, axis: .vertical)
        .lineLimit(2...5)
        .frame(minHeight: SchindlerTheme.minTap)
        .padding(10)
        .background(SchindlerTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }
  }

  private var photoRow: some View {
    HStack {
      PhotosPicker(selection: $photoItem, matching: .images, photoLibrary: .shared()) {
        Label(hasPhoto ? "Reemplazar foto" : "Agregar foto", systemImage: "camera.fill")
          .frame(minHeight: SchindlerTheme.minTap)
      }
      .disabled(isUploadingPhoto || isReadOnly)

      if isUploadingPhoto {
        ProgressView()
      } else if hasPhoto {
        Image(systemName: "checkmark.circle.fill")
          .foregroundStyle(.green)
          .accessibilityLabel("Foto adjunta")
      }
    }
  }

  private var typeLabel: String {
    switch task.responseType.uppercased() {
    case "BOOLEAN": return "Sí / No"
    case "NUMBER": return "Número"
    case "SINGLE_CHOICE": return "Selección"
    case "TEXT": return "Texto"
    default: return task.responseType
    }
  }

  private var canSave: Bool {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
      return true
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
    return response.responseJSON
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
      message = "Respuesta guardada."
      onChanged()
    } catch {
      message = "No se pudo guardar la respuesta."
    }
  }

  private func buildResponseValue() throws -> JSONValue {
    switch task.responseType.uppercased() {
    case "BOOLEAN":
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
