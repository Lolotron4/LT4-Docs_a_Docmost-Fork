// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dialog "Dateien umwandeln", einmal im Layout eingehängt (openConvert()).
import { Modal } from "@mantine/core";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { convertRequestAtom } from "./convert-store";
import { ConvertPanel } from "./convert-panel";

export function ConvertModalHost() {
  const { t } = useTranslation();
  const [{ request }, setState] = useAtom(convertRequestAtom);
  const close = () => setState({ request: null });
  return (
    <Modal opened={!!request} onClose={close} title={t("Convert files")} size="lg" centered>
      {request && <ConvertPanel request={request} onDone={close} />}
    </Modal>
  );
}

export default ConvertModalHost;
