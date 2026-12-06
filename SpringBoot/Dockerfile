FROM node:16-bullseye-slim AS frontend
WORKDIR /src
COPY vue/package*.json ./
RUN npm ci --no-audit --no-fund
COPY vue/babel.config.js vue/vue.config.js ./
COPY vue/public ./public
COPY vue/src ./src
RUN npm run build

FROM maven:3.9-eclipse-temurin-8 AS backend
WORKDIR /src
COPY SpringBoot/pom.xml ./
COPY SpringBoot/src ./src
RUN rm -rf src/main/resources/static
COPY --from=frontend /src/dist ./src/main/resources/static
RUN --mount=type=cache,target=/root/.m2/repository mvn -B -ntp -DskipTests package

FROM eclipse-temurin:8-jre-jammy
ENV TZ=Asia/Shanghai
WORKDIR /app
COPY --from=backend /src/target/demo-0.0.1-SNAPSHOT.jar /app/app.jar
EXPOSE 9090 8720
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
HEALTHCHECK --interval=10s --timeout=5s --start-period=45s --retries=12 \
  CMD wget -qO- http://127.0.0.1:9090/actuator/health | grep -q '"status":"UP"'
