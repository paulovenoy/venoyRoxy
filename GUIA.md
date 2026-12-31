# Guia de comandos da Roxy

## Abrir e encerrar um ticket

Use `/ticket abrir motivo:Preciso de ajuda` para iniciar o atendimento. Dentro do ticket, `/ticket call` cria uma sala de voz privada. Ao usar `/ticket fechar`, a Roxy exclui os canais associados ao atendimento.

## Enviar sugestões para votação

Configure o canal de sugestões do servidor. Depois, qualquer membro pode usar `/sugestao texto:Que tal uma noite de jogos?`. O texto aceita até 2.000 caracteres e a Roxy adiciona reações de aprovação e reprovação à publicação.

## Criar uma enquete de duas opções

Com a permissão **Gerenciar mensagens**, use `/enquete pergunta:Vamos jogar hoje?` para abrir uma votação com botões de sim e não. Preencha `opcao1` e `opcao2` se quiser comparar alternativas como sábado e domingo.

## Organizar um sorteio

Use `/sorteio premio:Cargo especial duracao:60` para abrir inscrições por uma hora. Os membros participam reagindo com 🎉. A duração aceita de 1 a 1.440 minutos. Mantenha a instância da Roxy ligada até o encerramento, pois o temporizador roda no processo do bot.

## Moderar uma conversa

- Para dar mais tempo entre mensagens, use `/lentidao segundos:30`. Para retirar o intervalo, use `/lentidao segundos:0` no mesmo canal. O comando exige **Gerenciar canais**.
- Para apagar mensagens recentes, use `/limpar quantidade:20` no canal desejado. Cada execução aceita de 1 a 100 mensagens e exige **Gerenciar mensagens**.
- Para silenciar temporariamente um membro, use `/castigo usuario:@membro minutos:10 motivo:Spam`. Para encerrar o castigo antes do prazo, use `/descastigo usuario:@membro`. Esses comandos exigem a permissão de moderar membros.
