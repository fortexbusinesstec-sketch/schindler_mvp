import SwiftData
import SwiftUI

/// Field annotations for parts used on-site (add / edit / delete).
struct MaterialsEditor: View {
  @Bindable var order: LocalWorkOrder
  let isReadOnly: Bool
  let executionStore: ExecutionStore
  var onChanged: () -> Void = {}

  @State private var noteText = ""
  @State private var editingMaterial: LocalMaterial?
  @State private var editText = ""
  @State private var message: String?
  @State private var isSaving = false

  private var sortedMaterials: [LocalMaterial] {
    order.materials.sorted { $0.materialDescription.localizedCaseInsensitiveCompare($1.materialDescription) == .orderedAscending }
  }

  var body: some View {
    Group {
      if sortedMaterials.isEmpty {
        Text(isReadOnly ? "Sin anotaciones." : "Nada anotado aún.")
          .foregroundStyle(.secondary)
      } else {
        ForEach(sortedMaterials, id: \.id) { material in
          Text(material.materialDescription)
            .font(.body)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityLabel(material.materialDescription)
            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
              if !isReadOnly {
                Button(role: .destructive) {
                  Task { await remove(material) }
                } label: {
                  Label("Eliminar", systemImage: "trash")
                }
                Button {
                  editingMaterial = material
                  editText = material.materialDescription
                } label: {
                  Label("Editar", systemImage: "pencil")
                }
                .tint(SchindlerTheme.brandRed)
              }
            }
            .contextMenu {
              if !isReadOnly {
                Button {
                  editingMaterial = material
                  editText = material.materialDescription
                } label: {
                  Label("Editar", systemImage: "pencil")
                }
                Button(role: .destructive) {
                  Task { await remove(material) }
                } label: {
                  Label("Eliminar", systemImage: "trash")
                }
              }
            }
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
    .sheet(item: $editingMaterial) { material in
      NavigationStack {
        Form {
          Section {
            TextField("Anotación", text: $editText, axis: .vertical)
              .lineLimit(2...6)
          } footer: {
            Text("Se guarda automáticamente en la OT.")
          }
        }
        .navigationTitle("Editar anotación")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button("Cancelar") {
              editingMaterial = nil
            }
            .frame(minHeight: SchindlerTheme.minTap)
          }
          ToolbarItem(placement: .confirmationAction) {
            Button("Guardar") {
              Task { await saveEdit(material) }
            }
            .disabled(editText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isSaving)
            .frame(minHeight: SchindlerTheme.minTap)
          }
        }
      }
      .presentationDetents([.medium])
    }
  }

  private var canAdd: Bool {
    !noteText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  @MainActor
  private func addNote() async {
    message = nil
    let note = noteText.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty else { return }

    isSaving = true
    defer { isSaving = false }

    do {
      try executionStore.enqueueMaterialNote(order: order, description: note)
      noteText = ""
      message = nil
      onChanged()
    } catch {
      message = "No se pudo guardar la anotación."
    }
  }

  @MainActor
  private func saveEdit(_ material: LocalMaterial) async {
    message = nil
    let note = editText.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !note.isEmpty else { return }

    isSaving = true
    defer { isSaving = false }

    do {
      try executionStore.enqueueUpdateMaterialNote(
        order: order,
        material: material,
        description: note
      )
      editingMaterial = nil
      onChanged()
    } catch {
      message = "No se pudo actualizar la anotación."
    }
  }

  @MainActor
  private func remove(_ material: LocalMaterial) async {
    message = nil
    isSaving = true
    defer { isSaving = false }

    do {
      try executionStore.enqueueRemoveMaterial(order: order, material: material)
      if editingMaterial?.id == material.id {
        editingMaterial = nil
      }
      onChanged()
    } catch {
      message = "No se pudo eliminar la anotación."
    }
  }
}
