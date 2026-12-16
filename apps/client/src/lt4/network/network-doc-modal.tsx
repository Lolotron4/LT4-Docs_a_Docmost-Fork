// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Netzwerk-Simulator: Netzdokumentation (IP-Adressplan) des aktuellen Netzes,
 * automatisch aus der Simulation erzeugt. Kopieren oder als Tabelle unter dem
 * Block einfügen. Web + App (nur relative Importe).
 */
import { useMemo, useState } from "react";
import { Button, Chip, Group, Modal, Stack, Text } from "@mantine/core";
import { IconCopy, IconTableExport } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { type NetDevice, type NetDocCol, type ResolvedNetwork, NET_DOC_ADVANCED_COLS, NET_DOC_COLS, netDocUsedCols, networkDocRows } from "@docmost/editor-ext";
import { NET_DOC_COL_LABEL, loadNetDocCols, saveNetDocCols } from "./network-texts";
import classes from "./network.module.css";

export default function NetworkDocModal(props: {
  opened: boolean;
  onClose: () => void;
  net: ResolvedNetwork;
  devices: NetDevice[];
  title: string;
  /** Als Tabelle unter dem Block einfügen (nur beim Bearbeiten) */
  onInsert?: (head: string[], rows: string[][]) => void;
}) {
  const { t } = useTranslation();
  const rows = useMemo(() => networkDocRows(props.net, props.devices), [props.net, props.devices]);
  const advanced = props.net.advanced;
  const [cols, setColsState] = useState<NetDocCol[]>(() => {
    const saved = loadNetDocCols();
    const own = saved?.filter((c) => advanced || !NET_DOC_ADVANCED_COLS.includes(c));
    if (own?.length) return own;
    const used = netDocUsedCols(rows, advanced);
    return used.filter((c) => !["prefix", "network", "broadcast", "first", "last"].includes(c));
  });
  // Letzte Spaltenauswahl merken (gilt für alle Netzwerk-Blöcke auf diesem Gerät)
  const setCols = (next: NetDocCol[]) => {
    setColsState(next);
    saveNetDocCols(next);
  };
  const [copied, setCopied] = useState(false);
  const multi = (dev: string) => rows.filter((r) => r.dev === dev).length > 1;
  const head = [t("Device"), ...cols.map((c) => t(NET_DOC_COL_LABEL[c]))];
  const body = rows.map((r) => [multi(r.dev) && !cols.includes("iface") ? `${r.label} (${r.cells.iface})` : r.label, ...cols.map((c) => r.cells[c] || "—")]);

  const copy = async () => {
    const tsv = [head, ...body].map((l) => l.join("\t")).join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* Zwischenablage nicht erlaubt */
    }
  };

  return (
    <Modal opened={props.opened} onClose={props.onClose} size="auto" title={`${t("Network documentation")}: ${props.title}`} centered>
      <Stack gap="sm" maw={1100}>
        <Text size="xs" c="dimmed">
          {t("Created automatically from the simulated network, including addresses assigned by DHCP.")}
        </Text>
        <Chip.Group multiple value={cols} onChange={(v) => setCols(NET_DOC_COLS.filter((c) => v.includes(c)))}>
          <Group gap={4}>
            {NET_DOC_COLS.filter((c) => advanced || !NET_DOC_ADVANCED_COLS.includes(c)).map((c) => (
              <Chip key={c} value={c} size="xs">
                {t(NET_DOC_COL_LABEL[c])}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
        {rows.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t("No end devices or routers in the network yet.")}
          </Text>
        ) : (
          <div className={classes.docWrap} style={{ paddingLeft: 0 }}>
            <table className={classes.docTable}>
              <thead>
                <tr>
                  {head.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((l, i) => (
                  <tr key={rows[i].key}>
                    {l.map((v, j) => (
                      <td key={j} className={j === 0 ? classes.docDevice : undefined}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Group justify="flex-end">
          <Button variant="default" leftSection={<IconCopy size={16} />} onClick={copy} disabled={!rows.length}>
            {copied ? t("Copied") : t("Copy")}
          </Button>
          {props.onInsert && (
            <Button
              leftSection={<IconTableExport size={16} />}
              disabled={!rows.length}
              onClick={() => {
                props.onInsert!(head, body);
                props.onClose();
              }}
            >
              {t("Insert as table below")}
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
