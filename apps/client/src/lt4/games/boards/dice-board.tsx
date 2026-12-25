// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Fünf Würfel": Würfel festhalten, neu würfeln, Feld eintragen.
import { useEffect, useState } from "react";
import { Button, Group, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BoardProps } from "../board-types";
import { DiceEntry, Die, ownDice, SeatDot } from "../parts";
import classes from "../games.module.css";

const FIELDS: [string, string][] = [
  ["Ones", "⚀"], ["Twos", "⚁"], ["Threes", "⚂"], ["Fours", "⚃"], ["Fives", "⚄"], ["Sixes", "⚅"],
  ["3 of a kind", "all dice"], ["4 of a kind", "all dice"], ["Full house", "25"], ["Small straight", "30"], ["Large straight", "40"], ["Five of a kind", "50"], ["Chance", "all dice"],
];
export function DiceBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const [keep, setKeep] = useState<boolean[]>(Array(5).fill(false));
  useEffect(() => setKeep(view.rolls ? [...view.kept] : Array(5).fill(false)), [view.rolls, view.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = game.status === "running";
  const toggle = (i: number) => setKeep((k) => k.map((v, j) => (j === i ? !v : v)));
  const canHold = myTurn && !!view.dice && view.rolls < 3;
  const row = (label: string, cells: (i: number) => React.ReactNode, note?: string) => (
    <Table.Tr key={label} className={classes.diceSum}>
      <Table.Th>{t(label)} {note && <Text span size="xs" c="dimmed" fw={400}>{note}</Text>}</Table.Th>
      {game.seats.map((_, i) => <Table.Td key={i}>{cells(i)}</Table.Td>)}
    </Table.Tr>
  );
  return (
    <Stack gap="sm" align="center">
      {running && (
        <>
          <Group gap="xs" justify="center" mih={72}>
            {view.dice ? view.dice.map((n: number, i: number) => {
              const held = myTurn ? keep[i] : view.kept[i];
              return (
                <button key={i} type="button" className={classes.holdDie} data-held={held || undefined} disabled={!canHold} aria-pressed={held} aria-label={`${n}${held ? `, ${t("held")}` : ""}`} onClick={() => toggle(i)}>
                  <Die n={n} size={52} color={held ? "#2f9e44" : undefined} />
                  <Text size="10px" c={held ? "green" : "transparent"} fw={700}>{t("held")}</Text>
                </button>
              );
            }) : <Text size="sm" c="dimmed">{myTurn ? !ownDice(game) && t("Roll all five dice.") : t("{{name}} is rolling …", { name: nameOf(view.turn) })}</Text>}
          </Group>
          {myTurn && ownDice(game) && view.rolls < 3 && !(view.dice && keep.every(Boolean)) && (
            <DiceEntry
              key={`${view.rolls}${keep.join()}`} count={view.dice ? keep.filter((k) => !k).length : 5} busy={busy} onRoll={(dice) => move({ t: "roll", keep, dice })}
              label={view.dice ? t("Roll again with {{n}} dice and tap the results ({{m}} left).", { n: keep.filter((k) => !k).length, m: 3 - view.rolls }) : undefined}
            />
          )}
          {myTurn && (
            <Group gap="sm" justify="center">
              {!ownDice(game) && <Button data-autofocus loading={busy} disabled={view.rolls >= 3 || (!!view.dice && keep.every(Boolean))} onClick={() => move({ t: "roll", keep })}>
                🎲 {view.dice ? t("Roll again ({{n}} left)", { n: 3 - view.rolls }) : t("Roll the dice")}
              </Button>}
              {view.dice && <Text size="sm" c="dimmed">{view.rolls < 3 ? t("Click dice to hold them, or choose a field.") : t("Choose a field now.")}</Text>}
            </Group>
          )}
        </>
      )}
      <Table.ScrollContainer minWidth={game.seats.length > 3 ? 170 + game.seats.length * 74 : 280} w="100%" maw={260 + game.seats.length * 110}>
        <Table className={classes.diceSheet} withTableBorder withColumnBorders verticalSpacing={3} aria-label={t("Score sheet")}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th />
              {game.seats.map((_, i) => (
                <Table.Th key={i} data-turn={(running && view.turn === i) || undefined}><Group gap={4} wrap="nowrap" justify="center"><SeatDot seat={i} /><Text size="xs" fw={600} truncate maw={90}>{nameOf(i)}</Text></Group></Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {FIELDS.flatMap(([name, note], f) => [
              <Table.Tr key={name}>
                <Table.Th>{t(name)} <Text span size="xs" c="dimmed" fw={400}>{t(note)}</Text></Table.Th>
                {game.seats.map((_, i) => {
                  const value = view.sheets[i][f];
                  const free = value === null && i === view.turn && view.options && running;
                  return (
                    <Table.Td key={i}>
                      {value !== null ? <b>{value}</b> : free && myTurn && i === seat ? (
                        <button type="button" className={classes.diceOption} data-f={f} data-zero={!view.options[f] || undefined} disabled={busy} onClick={() => move({ t: "score", f })} aria-label={`${t(name)}: ${view.options[f]}`}>{view.options[f]}</button>
                      ) : ""}
                    </Table.Td>
                  );
                })}
              </Table.Tr>,
              ...(f === 5 ? [row("Bonus", (i) => (view.totals[i].bonus ? "35" : `${view.totals[i].upper}/63`), "35")] : []),
            ])}
            {row("Total", (i) => <b>{view.totals[i].total}</b>)}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
}
