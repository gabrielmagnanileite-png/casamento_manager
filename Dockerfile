FROM nginx:alpine

# Copia os arquivos do app para o servidor web
COPY . /usr/share/nginx/html

# Nginx escuta na porta 80
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
