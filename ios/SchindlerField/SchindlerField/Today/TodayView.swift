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
            VStack(spacing: 14) {
              ZStack {
                Circle()
                  .fill(SchindlerTheme.brandRed.opacity(0.1))
                  .frame(width: 64, height: 64)
                Image(systemName: "tray.fill")
                  .font(.system(size: 26))
                  .foregroundStyle(SchindlerTheme.brandRedAdaptive)
              }

              VStack(spacing: 4) {
                Text("No hay órdenes descargadas")
                  .font(.headline.weight(.semibold))
                Text("Desliza hacia abajo para sincronizar tus OTs asignadas.")
                  .font(.subheadline)
                  .foregroundStyle(SchindlerTheme.secondaryLabel)
                  .multilineTextAlignment(.center)
              }
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 24)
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
          .font(emphasized ? .title3.weight(.bold) : .headline.weight(.semibold))
          .foregroundStyle(.primary)
          .multilineTextAlignment(.leading)
        Spacer(minLength: 8)
        StatusBadgeView(
          title: OrderPresentation.statusLabel(order.status),
          color: statusColor,
          iconName: SchindlerTheme.statusIcon(for: order.status)
        )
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
            .foregroundStyle(SchindlerTheme.brandRedAdaptive)
        }
      }

      if let local = OrderPresentation.localStatusLabel(order.localExecutionStatus) {
        Label(local, systemImage: "arrow.triangle.2.circlepath")
          .font(.caption.weight(.medium))
          .foregroundStyle(SchindlerTheme.brandRedAdaptive)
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
        .foregroundStyle(SchindlerTheme.brandRedAdaptive.opacity(0.85))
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
