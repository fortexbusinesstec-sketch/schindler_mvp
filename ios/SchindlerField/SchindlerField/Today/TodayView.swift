import SwiftData
import SwiftUI

struct TodayView: View {
  @Environment(AppModel.self) private var appModel
  @Query(sort: \LocalWorkOrder.visitDateTime, order: .forward) private var orders: [LocalWorkOrder]

  private var prioritized: [LocalWorkOrder] {
    OrderPresentation.prioritized(orders)
  }

  private var nextOrder: LocalWorkOrder? {
    OrderPresentation.nextOrder(from: orders)
  }

  var body: some View {
    NavigationStack {
      List {
        if let nextOrder {
          Section {
            NavigationLink {
              WorkOrderDetailView(order: nextOrder)
            } label: {
              WorkOrderRow(order: nextOrder, emphasized: true)
            }
          } header: {
            Label("Próxima OT", systemImage: "clock.fill")
              .font(.subheadline.weight(.semibold))
              .foregroundStyle(SchindlerTheme.secondaryLabel)
              .textCase(nil)
          }
        }

        Section {
          if prioritized.isEmpty {
            VStack(spacing: 8) {
              Image(systemName: "tray")
                .font(.title2)
                .foregroundStyle(SchindlerTheme.secondaryLabel)
              Text("No hay órdenes descargadas")
                .font(.body.weight(.medium))
              Text("Desliza hacia abajo para sincronizar.")
                .font(.subheadline)
                .foregroundStyle(SchindlerTheme.secondaryLabel)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 20)
            .accessibilityElement(children: .combine)
          } else {
            ForEach(prioritized, id: \.id) { order in
              NavigationLink {
                WorkOrderDetailView(order: order)
              } label: {
                WorkOrderRow(order: order, emphasized: false)
              }
            }
          }
        } header: {
          Label("Asignadas", systemImage: "list.bullet.rectangle")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(SchindlerTheme.secondaryLabel)
            .textCase(nil)
        }
      }
      .listStyle(.insetGrouped)
      .scrollContentBackground(.hidden)
      .background(SchindlerTheme.canvas)
      .navigationTitle("Hoy")
      .navigationBarTitleDisplayMode(.large)
      .refreshable {
        await appModel.refreshManually()
      }
    }
  }
}

private struct WorkOrderRow: View {
  let order: LocalWorkOrder
  let emphasized: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        Text(OrderPresentation.clientName(from: order))
          .font(emphasized ? .title3.weight(.semibold) : .headline)
          .foregroundStyle(.primary)
          .multilineTextAlignment(.leading)
        Spacer(minLength: 8)
        Text(OrderPresentation.statusLabel(order.status))
          .font(.caption.weight(.semibold))
          .foregroundStyle(statusColor)
          .padding(.horizontal, 10)
          .padding(.vertical, 5)
          .background(statusColor.opacity(0.12))
          .clipShape(Capsule())
      }

      metaRow(systemImage: "calendar", text: OrderPresentation.formattedVisit(order.visitDateTime))
      metaRow(systemImage: "mappin.and.ellipse", text: OrderPresentation.address(from: order), lineLimit: 2)

      HStack(spacing: 8) {
        Label(order.workOrderType, systemImage: "wrench.and.screwdriver.fill")
          .font(.caption.weight(.medium))
          .foregroundStyle(SchindlerTheme.secondaryLabel)
          .labelStyle(.titleAndIcon)

        Text("·")
          .foregroundStyle(.tertiary)

        Text(OrderPresentation.equipmentCode(from: order))
          .font(.caption)
          .foregroundStyle(SchindlerTheme.secondaryLabel)

        if order.pendingCount > 0 {
          Text("·")
            .foregroundStyle(.tertiary)
          Text("\(order.pendingCount) pend.")
            .font(.caption.weight(.semibold))
            .foregroundStyle(SchindlerTheme.brandRed)
        }
      }

      if let local = OrderPresentation.localStatusLabel(order.localExecutionStatus) {
        Label(local, systemImage: "arrow.triangle.2.circlepath")
          .font(.caption.weight(.medium))
          .foregroundStyle(SchindlerTheme.brandRed)
      }
    }
    .padding(.vertical, 6)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(accessibilitySummary)
  }

  private func metaRow(systemImage: String, text: String, lineLimit: Int = 1) -> some View {
    Label {
      Text(text)
        .font(.subheadline)
        .foregroundStyle(SchindlerTheme.secondaryLabel)
        .lineLimit(lineLimit)
    } icon: {
      Image(systemName: systemImage)
        .font(.caption)
        .foregroundStyle(SchindlerTheme.brandRed.opacity(0.85))
        .frame(width: 16)
    }
    .labelStyle(.titleAndIcon)
  }

  private var statusColor: Color {
    SchindlerTheme.statusColor(for: order.status)
  }

  private var accessibilitySummary: String {
    [
      OrderPresentation.clientName(from: order),
      OrderPresentation.statusLabel(order.status),
      OrderPresentation.formattedVisit(order.visitDateTime),
      OrderPresentation.address(from: order),
    ].joined(separator: ", ")
  }
}
