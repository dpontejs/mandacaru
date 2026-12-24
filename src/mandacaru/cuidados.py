"""O que dizer depois da checagem, com o porquê.

Fontes, lidas em 24/12/2026: Universidade de Maryland (extension.umd.edu: overwatered-indoor-plants e
watering-indoor-plants), Iowa State (diagnosing-houseplant-problems-related-poor-culture), RHS
(how-to-help-a-poorly-houseplant) e Universidade de Illinois (houseplants/watering).

- Regar até a água sair pelo furo e esvaziar o pratinho: Maryland, Illinois.
- Murcha ou amarela com terra molhada pode ser excesso, e parece sede: Maryland, Iowa State, RHS.
- Seca que soltou das bordas do vaso precisa de mais de uma rega: Maryland.
- Raiz escura e mole é sinal de excesso (RHS); replantar em terra nova que escorra bem (Iowa State).
- Seca, a planta amarela e solta primeiro as folhas mais velhas, de baixo: RHS.
- Cacto e suculenta precisam de muito menos água, e a regra do dedo não vale para eles: Maryland. Em vaso
  grande, a mesma página manda usar um palito até o fundo; aqui ele serve também para os dois.
- Calor (RHS), frio (RHS), pouca luz (RHS) e corrente de ar (RHS) também murcham ou amarelam.
"""

from mandacaru.agenda import Folhas, Terra

GUARDAM_AGUA = {"cacto", "suculenta"}

ORIENTACOES: dict[tuple[Terra, Folhas], tuple[str, str]] = {
    ("seca", "normais"): (
        "Regue hoje",
        "A terra secou e as folhas ainda estão firmes: é a hora certa. Molhe até a água sair pelo furo do "
        "vaso e depois esvazie o pratinho.",
    ),
    ("seca", "murchas"): (
        "Regue hoje",
        "Terra seca com folha murcha é sede. Molhe até a água sair pelo furo do vaso e depois esvazie o "
        "pratinho. Se a terra encolheu e soltou das bordas, regue mais de uma vez, com calma.",
    ),
    ("seca", "amarelas"): (
        "Regue hoje",
        "Com a terra seca, as folhas de baixo costumam amarelar e cair primeiro: é sede. Molhe até a água "
        "sair pelo furo do vaso e depois esvazie o pratinho. Se continuar amarelando, pode ser pouca luz.",
    ),
    ("umida", "normais"): (
        "Ainda não regue",
        "A raiz ainda tem água e as folhas estão firmes. Regar agora só tiraria o ar da terra.",
    ),
    ("umida", "murchas"): (
        "Não regue agora",
        "Folha murcha com terra úmida pode ser água demais: sem ar, a raiz não consegue beber, e a planta "
        "parece com sede. Veja se o vaso não está parado na água. Calor forte ou frio também murcham.",
    ),
    ("umida", "amarelas"): (
        "Não regue agora",
        "Folha amarelando com terra úmida pode ser água demais. Veja se o vaso não está parado na água. Pouca "
        "luz e vento frio também amarelam.",
    ),
    ("encharcada", "normais"): (
        "Não regue agora",
        "Tem água demais na terra, e a raiz precisa de ar. Esvazie o pratinho e veja se o furo do vaso não está "
        "entupido.",
    ),
    ("encharcada", "murchas"): (
        "Não regue agora",
        "Murchar com a terra encharcada é sinal de água demais, não de sede. Esvazie o pratinho e confira o furo "
        "do vaso. Se puder, olhe as raízes: escuras e moles, elas estão apodrecendo, e vale trocar por terra "
        "nova, que escorra bem.",
    ),
    ("encharcada", "amarelas"): (
        "Não regue agora",
        "Amarelar com a terra encharcada é sinal de água demais. Esvazie o pratinho e confira o furo do vaso. Se "
        "puder, olhe as raízes: escuras e moles, elas estão apodrecendo, e vale trocar por terra nova, que "
        "escorra bem.",
    ),
}

_REGAR_ATE_O_FUNDO = "Molhe até a água sair pelo furo do vaso e depois esvazie o pratinho."
SECAS_ATE_O_FUNDO: dict[Folhas, str] = {
    "normais": f"A terra secou até o fundo do vaso: para quem guarda água no corpo, é a hora certa. {_REGAR_ATE_O_FUNDO}",
    "murchas": f"Murchar ou enrugar com a terra seca até o fundo é sede. {_REGAR_ATE_O_FUNDO}",
    "amarelas": f"Com a terra seca até o fundo, pode ser sede. {_REGAR_ATE_O_FUNDO} Se continuar amarelando, pode ser pouca luz.",
}


def orientar(terra: Terra, folhas: Folhas, forma: str) -> tuple[str, str]:
    """Título e porquê."""
    titulo, porque = ORIENTACOES[terra, folhas]
    if terra == "seca" and forma in GUARDAM_AGUA:
        porque = SECAS_ATE_O_FUNDO[folhas]
    return titulo, porque
