import SwiftData
import SwiftUI

/// Field-tech friendly materials notes: one short annotation, not a warehouse form.
struct MaterialsEditor: View {
  @Bindable var order: LocalWorkOrder
  let isReadOnly: Bool
  let executionStore: ExecutionStore
  var onChanged: () -> Void = {}

  @State private var noteText = ""
  @State private var message: String?
  @State private var isSaving = false

  var body: some View {
    Group {
      if order.materials.isEmpty {
        Text(isReadOnly ? "Sin anotaciones." : "Nada anotado aún.")
          .foregroundStyle(.secondary)
      } else {
        ForEach(order.materials, id: \.id) { material in
          VStack(alignment: .leading, spacing: 2) {
            Text(material.materialDescription)
              .font(.body)
            if material.quantity != 1 || !(material.unit?.isEmpty ?? true) {
              Text(quantityLine(material))
                .font(.caption)
                .foregroundStyle(.secondary)
            }
          }
          .accessibilityElement(children: .combine)
        }
      }

      if !isReadOnly {
        TextField("Ej. Cable 3m, tornillos M8…", text: $noteText, axis: .vertical)
          .lineLimit(1...3)
          .disabled(isSaving)
          .onSubmit { Task { await addNote() } }
          .submitLabel(.done)

        Button {
          Task { await addNote() }
        } label: {
          HStack {
            Label("Agregar anotación", systemImage: "plus.circle.fill")
            if isSaving {
              Spacer()
              ProgressView()
            }
          }
          .frame(minHeight: SchindlerTheme.minTap)
        }
        .tint(SchindlerTheme.brandRed)
        .disabled(isSaving || !canAdd)

        if let message {
          Text(message)
            .font(.footnote)
            .foregroundStyle(message.contains("No se pudo") ? .red : .secondary)
        }
      }
    }
  }

  private var canAdd: Bool {
    !noteText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  private func quantityLine(_ material: LocalMaterial) -> String {
    var parts = ["Cant. \(formatQuantity(material.quantity))"]
    if let unit = material.unit, !unit.isEmpty {
      parts.append(unit)
    }
    return parts.joined(separator: " ")
  }

  private func formatQuantity(_ value: Double) -> String {
    if value.rounded() == value {
      return String(Int(value))
    }
    return String(value)
  }

  @MainActor
  private func addNote() async {
    message = nil
    let note = noteText.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty else { return }

    isSaving = true
    defer { isSaving = false }

    do {
      // Quantity 1 satisfies API validation; technicians only capture a free-text note.
      try executionStore.enqueueMaterial(
        order: order,
        componentId: nil,
        sapPartCode: nil,
        actionType: nil,
        description: note,
        quantity: 1,
        unit: nil,
        observation: nil
      )
      noteText = ""
      message = nil
      onChanged()
    } catch {
      message = "No se pudo guardar la anotación."
    }
  }
}
