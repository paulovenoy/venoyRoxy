# Guia de comandos da Roxy

## Abrir e encerrar um ticket

Use `/ticket abrir motivo:Preciso de ajuda` para iniciar o atendimento. Dentro do ticket, `/ticket call` cria uma sala de voz privada. Ao usar `/ticket fechar`, a Roxy exclui os canais associados ao atendimento.

## Enviar sugestões para votação

Configure o canal de sugestões do servidor. Depois, qualquer membro pode usar `/sugestao texto:Que tal uma noite de jogos?`. O texto aceita até 2.000 caracteres e a Roxy adiciona reações de aprovação e reprovação à publicação.

## Criar uma enquete de duas opções

Com a permissão **Gerenciar mensagens**, use `/enquete pergunta:Vamos jogar hoje?` para abrir uma votação com botões de sim e não. Preencha `opcao1` e `opcao2` se quiser comparar alternativas como sábado e domingo.

## Organizar um sorteio

Use `/sorteio premio:Cargo especial duracao:60` para abrir inscrições por uma hora. Os membros participam reagindo com 🎉. A duração aceita de 1 a 1.440 minutos. Mantenha a instância da Roxy ligada até o encerramento, pois o temporizador roda no processo do bot.
