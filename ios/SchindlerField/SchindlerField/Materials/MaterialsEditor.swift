import SwiftData
import SwiftUI

struct MaterialsEditor: View {
  @Bindable var order: LocalWorkOrder
  let isReadOnly: Bool
  let executionStore: ExecutionStore
  var onChanged: () -> Void = {}

  @State private var descriptionText = ""
  @State private var quantityText = ""
  @State private var sapPartCode = ""
  @State private var actionType = ""
  @State private var observation = ""
  @State private var unit = ""
  @State private var message: String?
  @State private var isSaving = false

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if order.materials.isEmpty {
        Text("Sin repuestos registrados.")
          .font(.subheadline)
          .foregroundStyle(.secondary)
      } else {
        ForEach(order.materials, id: \.id) { material in
          VStack(alignment: .leading, spacing: 4) {
            Text(material.materialDescription)
              .font(.body.weight(.medium))
            Text(quantityLine(material))
              .font(.caption)
              .foregroundStyle(.secondary)
            if let obs = material.observation, !obs.isEmpty {
              Text(obs)
                .font(.caption)
                .foregroundStyle(.secondary)
            }
          }
          .padding(.vertical, 2)
          .accessibilityElement(children: .combine)
        }
      }

      if !isReadOnly {
        Divider()

        TextField("Descripción", text: $descriptionText)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Cantidad", text: $quantityText)
          .keyboardType(.decimalPad)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Unidad (opcional)", text: $unit)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Código SAP (opcional)", text: $sapPartCode)
          .textInputAutocapitalization(.characters)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Acción (opcional)", text: $actionType)
          .frame(minHeight: SchindlerTheme.minTap)

        TextField("Observación (opcional)", text: $observation, axis: .vertical)
          .lineLimit(2...4)
          .frame(minHeight: SchindlerTheme.minTap)

        Button {
          Task { await addMaterial() }
        } label: {
          HStack {
            Text("Agregar repuesto")
              .fontWeight(.semibold)
            if isSaving {
              ProgressView()
            }
          }
          .frame(maxWidth: .infinity, minHeight: SchindlerTheme.minTap, alignment: .leading)
        }
        .tint(SchindlerTheme.brandRed)
        .disabled(isSaving || !canAdd)

        if let message {
          Text(message)
            .font(.footnote)
            .foregroundStyle(message.contains("No se pudo") || message.contains("mayor") ? .red : .secondary)
        }
      }
    }
    .padding(.vertical, 4)
  }

  private var canAdd: Bool {
    let desc = descriptionText.trimmingCharacters(in: .whitespacesAndNewlines)
    let qty = Double(quantityText.replacingOccurrences(of: ",", with: "."))
    return !desc.isEmpty && qty != nil && (qty ?? 0) > 0
  }

  private func quantityLine(_ material: LocalMaterial) -> String {
    var parts = ["Cantidad: \(formatQuantity(material.quantity))"]
    if let unit = material.unit, !unit.isEmpty {
      parts.append(unit)
    }
    if let sap = material.sapPartCode, !sap.isEmpty {
      parts.append("SAP \(sap)")
    }
    if let action = material.actionType, !action.isEmpty {
      parts.append(action)
    }
    return parts.joined(separator: " · ")
  }

  private func formatQuantity(_ value: Double) -> String {
    if value.rounded() == value {
      return String(Int(value))
    }
    return String(value)
  }

  @MainActor
  private func addMaterial() async {
    message = nil
    isSaving = true
    defer { isSaving = false }

    let desc = descriptionText.trimmingCharacters(in: .whitespacesAndNewlines)
    let normalizedQty = quantityText.replacingOccurrences(of: ",", with: ".")
    guard let quantity = Double(normalizedQty), quantity > 0 else {
      message = "La cantidad debe ser mayor que cero."
      return
    }

    let sap = sapPartCode.trimmingCharacters(in: .whitespacesAndNewlines)
    let action = actionType.trimmingCharacters(in: .whitespacesAndNewlines)
    let obs = observation.trimmingCharacters(in: .whitespacesAndNewlines)
    let unitValue = unit.trimmingCharacters(in: .whitespacesAndNewlines)

    do {
      try executionStore.enqueueMaterial(
        order: order,
        componentId: nil,
        sapPartCode: sap.isEmpty ? nil : sap,
        actionType: action.isEmpty ? nil : action,
        description: desc,
        quantity: quantity,
        unit: unitValue.isEmpty ? nil : unitValue,
        observation: obs.isEmpty ? nil : obs
      )
      descriptionText = ""
      quantityText = ""
      sapPartCode = ""
      actionType = ""
      observation = ""
      unit = ""
      message = "Repuesto agregado."
      onChanged()
    } catch ExecutionStoreError.invalidQuantity {
      message = "La cantidad debe ser mayor que cero."
    } catch {
      message = "No se pudo agregar el repuesto."
    }
  }
}
