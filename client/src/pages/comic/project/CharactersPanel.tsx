import { EntityDirectory, useDirectorySelection } from "@/platform";
import { i18n as uiI18n, useTranslation as useUiTranslation, toUiText as uiTextValue } from "@/i18n";
import { useState } from "react";
import { Users } from "lucide-react";
import { type ComicCharacter } from "@/api/comic";
import {CharacterList,CharacterDetail} from "./characters";

import { FactsSection } from "./continuity";
export function CharactersPanel({
  project,
  provider,
}: {
  project: { id: string; characters: ComicCharacter[] };
  provider: string;
}) {
  useUiTranslation("comicCharacters");
  const [selectedCharacterId, setSelectedCharacterId] = useState(project.characters[0]?.id ?? "");

  const directory = useDirectorySelection("itemId", project.characters);
  const list = <EntityDirectory {...directory} title={uiI18n.t("comicCharacters", {ns: "workspace"})} collection={`comic:${project.id}:characters`}
    rows={project.characters.map(item => ({id: item.id, label: item.name, description: item.persona}))}/>;
  if (project.characters.length === 0) {
    return (
      <div className="space-y-2 py-12 text-center text-sm text-muted-foreground">
        {list}<Users className="mx-auto h-10 w-10 opacity-30" />
        <p>{uiI18n.t("noCharactersYet", {ns: "comicCharacters"})}</p>
        <p className="text-xs">{uiI18n.t("importAContentSourceToExtractItsCharactersHere", {ns: "comicCharacters"})}</p>
      </div>
    );
  }

  const selectedCharacter =
    directory.host ? project.characters.find(character => directory.includes(character.id)) : project.characters.find(character => character.id === selectedCharacterId) ?? project.characters[0];

  return (
    <div className="space-y-4">
      {list}<div className={directory.host ? "min-w-0" : "grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]"}>
        {!directory.host && selectedCharacter && <CharacterList
          characters={project.characters}
          selectedCharacterId={selectedCharacter.id}
          onSelect={setSelectedCharacterId}
        />}
        {selectedCharacter && <CharacterDetail key={selectedCharacter.id} character={selectedCharacter} provider={provider} />}
      </div>
      <div className="rounded-lg border bg-background">
        <FactsSection projectId={project.id} />
      </div>
    </div>
  );
}
