import React from "react"
import {
  Document,
  Page,
  View,
  Text,
  Image as PdfImage,
  StyleSheet,
} from "@react-pdf/renderer"

export interface ReportPdfData {
  reportType: "CORRECTIVE" | "EMERGENCY"
  orderNumber: string
  visitDate: string
  completedDate: string
  senderName: string
  senderTitle: string
  recipientName: string
  clientName: string
  clientAddress: string
  contractType: string
  equipmentType: string
  equipmentCode: string
  equipmentModel: string
  capacityKg: number | string
  speedMs: number | string
  powerVoltage?: string
  tractionSystem?: string
  serviceSummaryText: string
  observationsText: string
  executiveName: string
  executiveTitle: string
  executiveSignatureUrl?: string | null
  logoUrl?: string | null
  companyName?: string
  photos?: Array<{ id: string; url: string; category: string }>
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 70,
    paddingRight: 45,
    paddingBottom: 60,
    paddingLeft: 45,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#000000",
    backgroundColor: "#FFFFFF",
  },

  // Header Logo Superior Derecho
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  companyName: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#000000",
  },
  logo: {
    width: 100,
    height: 38,
    objectFit: "contain",
  },

  // Bloque De / Para Alinado con Dos Puntos
  partiesBox: {
    marginBottom: 10,
  },
  partyRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  partyLabel: {
    width: 65,
    fontWeight: "bold",
    fontSize: 9.5,
    color: "#000000",
  },
  partyColon: {
    width: 15,
    fontWeight: "bold",
    fontSize: 9.5,
    color: "#000000",
  },
  partyValue: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#000000",
    lineHeight: 1.3,
  },
  dividerLine: {
    borderBottomWidth: 1,
    borderBottomColor: "#70726F",
    marginVertical: 12,
  },

  // Títulos de Sección Estándar Schindler
  sectionTitle: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#000000",
    marginTop: 10,
    marginBottom: 8,
  },

  // Filas Clave - Dos Puntos - Valor
  kvRow: {
    flexDirection: "row",
    marginBottom: 5,
    alignItems: "flex-start",
  },
  kvLabel: {
    width: 165,
    fontSize: 9,
    fontWeight: "bold",
    color: "#000000",
  },
  kvColon: {
    width: 15,
    fontSize: 9,
    fontWeight: "bold",
    color: "#000000",
  },
  kvValue: {
    flex: 1,
    fontSize: 9,
    color: "#000000",
    lineHeight: 1.3,
  },

  // Texto Introductorio Norma EN81
  introParagraph: {
    fontSize: 8.5,
    color: "#000000",
    lineHeight: 1.4,
    marginBottom: 10,
    textAlign: "justify",
  },

  // Cierre Legal Estándar
  legalBox: {
    marginTop: 15,
    paddingTop: 10,
    borderTopWidth: 0.8,
    borderTopColor: "#70726F",
  },
  legalTitle: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#000000",
    marginBottom: 3,
  },
  legalText: {
    fontSize: 8,
    color: "#333333",
    lineHeight: 1.3,
    marginBottom: 6,
  },
  coverageText: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#DC0000",
    textAlign: "center",
    marginTop: 6,
    fontStyle: "italic",
  },

  // Firma Digital
  signatureBox: {
    marginTop: 20,
    alignItems: "flex-start",
  },
  signatureImage: {
    width: 130,
    height: 50,
    objectFit: "contain",
    marginBottom: 4,
  },
  signatureLine: {
    width: 180,
    borderTopWidth: 1,
    borderTopColor: "#000000",
    alignItems: "center",
    paddingTop: 4,
  },
  signatureName: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#000000",
  },
  signatureRole: {
    fontSize: 8,
    color: "#555555",
  },

  // Footer Fijo
  footer: {
    position: "absolute",
    left: 45,
    right: 45,
    bottom: 20,
    height: 25,
    borderTopWidth: 0.6,
    borderTopColor: "#BFC1BD",
    paddingTop: 5,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    color: "#70726F",
    fontSize: 7.5,
  },
})

export function ReportPdfDocument({ data }: { data: ReportPdfData }) {
  const isEmergency = data.reportType === "EMERGENCY"

  return (
    <Document title={`Informe_Schindler_OT_${data.orderNumber}`}>
      <Page size="A4" style={styles.page}>
        {/* Footer Fijo */}
        <View style={styles.footer} fixed>
          <Text>Ascensores Schindler del Perú S.A. · Av. Javier Prado Este 444, San Isidro, Lima · Central 24h: +51 01 253 5555</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `www.schindler.pe · Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>

        {/* Encabezado: nombre empresa + logo */}
        <View style={styles.headerRow}>
          <Text style={styles.companyName}>{data.companyName || "Ascensores Schindler del Perú S.A"}</Text>
          {data.logoUrl ? (
            <PdfImage src={data.logoUrl} style={styles.logo} />
          ) : null}
        </View>

        {/* Bloque De / Para */}
        <View style={styles.partiesBox}>
          <View style={styles.partyRow}>
            <Text style={styles.partyLabel}>De</Text>
            <Text style={styles.partyColon}>:</Text>
            <Text style={styles.partyValue}>{data.senderName || "Sr. Olegario Regalado\nSupervisor de Mantenimiento\nAscensores Schindler del Perú S.A."}</Text>
          </View>
          <View style={styles.partyRow}>
            <Text style={styles.partyLabel}>Para</Text>
            <Text style={styles.partyColon}>:</Text>
            <Text style={styles.partyValue}>{data.recipientName || data.clientName || "Sr. Diomedes Zapata Muñoz\nPresidente de la Junta de Propietarios"}</Text>
          </View>
        </View>

        <View style={styles.dividerLine} />

        {/* I. Información del cliente */}
        <Text style={styles.sectionTitle}>I.    Información del cliente</Text>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Razón social</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.clientName || "Cliente Registrado"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Dirección</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.clientAddress || "Sede Principal"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Tipo de contrato</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.contractType || "Estándar (SS)"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Código del ascensor</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.equipmentCode || data.orderNumber}</Text>
        </View>

        {/* II. Características técnicas del ascensor */}
        <Text style={styles.sectionTitle}>II.   Características técnicas del ascensor</Text>

        <Text style={styles.introParagraph}>
          El ascensor ha sido fabricado por Schindler cumpliendo los estándares internacionales señalados en la norma EN81 (Norma Europea, publicada por el Comité Européenne de Normalisation, Vestion 1998) por lo tanto, todos los dispositivos que conforman este equipos han sido sometidos a las más exigentes pruebas de control de calidad. A continuación detallamos las características del equipo instalado en el edificio.
        </Text>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Tipo</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.equipmentType || "Ascensor para pasajeros"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Carga Útil</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.capacityKg ? `${data.capacityKg} Kg` : "630 Kg"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Velocidad</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.speedMs ? `${data.speedMs} metro / segundo` : "1.0 metro / segundo"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Fuerza motriz</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.powerVoltage || "220 voltios"}</Text>
        </View>

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Sistema de tracción</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.tractionSystem || data.equipmentModel || "VVVF Biodyn 12"}</Text>
        </View>

        {/* III. Resumen del Servicio / Dispositivos de Seguridad */}
        <Text style={styles.sectionTitle}>
          {isEmergency ? "III.  Resumen de Servicios de Atención de Emergencia" : "III. Características - Dispositivos de seguridad"}
        </Text>

        {!isEmergency && (
          <>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Limitador de velocidad en descenso</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>GBP</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Cable de limitador</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>6 mm de diámetro</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Cables suspensión</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>02 fajas de 30 cables c/u.</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Amortiguadores de cabina</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>01 Acla Tipo Celasto</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Amortiguadores de contrapeso</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>01 Acla Tipo Celasto</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Freno de Seguridad</Text>
              <Text style={styles.kvColon}>:</Text>
              <Text style={styles.kvValue}>GED 15 para riel de 9 mm</Text>
            </View>
          </>
        )}

        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Detalle del servicio</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.serviceSummaryText}</Text>
        </View>

        {/* IV. Observaciones del equipo */}
        <Text style={styles.sectionTitle}>IV.  Observaciones del equipo</Text>
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>Observaciones</Text>
          <Text style={styles.kvColon}>:</Text>
          <Text style={styles.kvValue}>{data.observationsText}</Text>
        </View>

        {/* V. Panel Fotográfico de Evidencias */}
        {data.photos && data.photos.length > 0 && (
          <View wrap={false}>
            <Text style={styles.sectionTitle}>V.   Panel Fotográfico de Evidencias</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
              {data.photos.slice(0, 4).map((p) => (
                <View key={p.id} style={{ width: "48%", borderWidth: 0.5, borderColor: "#BFC1BD", padding: 3 }}>
                  <PdfImage src={p.url} style={{ width: "100%", height: 100, objectFit: "cover" }} />
                  <Text style={{ fontSize: 7.5, textAlign: "center", marginTop: 2, color: "#555" }}>{p.category}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Cierre Estándar Schindler */}
        <View style={styles.legalBox} wrap={false}>
          <Text style={styles.legalTitle}>Repuestos Originales Schindler</Text>
          <Text style={styles.legalText}>
            Sin importar los años que tenga un ascensor siempre contará con los repuestos originales que necesite. Schindler mantiene alta disponibilidad de partes y componentes, listos para ser enviados al lugar donde se requiera.
          </Text>

          <Text style={styles.legalTitle}>Atención de Emergencia SAC</Text>
          <Text style={styles.legalText}>
            En caso de que un equipo necesite atención puede contar con el SAC Schindler para responder rápida y profesionalmente (+51 01 253 5555). En cualquier momento del día, en cualquier día del año, con una sola llamada hará que la red de servicios Schindler entre en acción de inmediato.
          </Text>

          <Text style={styles.coverageText}>
            Sirva la presente para los fines que el cliente esté en cobertura.
          </Text>
        </View>

        {/* Firma Digital */}
        <View style={styles.signatureBox} wrap={false}>
          {data.executiveSignatureUrl ? (
            <PdfImage src={data.executiveSignatureUrl} style={styles.signatureImage} />
          ) : null}
          <View style={styles.signatureLine}>
            <Text style={styles.signatureName}>{data.executiveName || "Ing. Melvin Meza"}</Text>
            <Text style={styles.signatureRole}>{data.executiveTitle || "Ejecutivo Cuentas Clave / Supervisor"}</Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}
