package com.planazo.entradas;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:planazo-tests;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.auth.jwt-secret=VGhpcy1pcy1hLWRldi1zZWNyZXQta2V5LWZvci1sb2NhbC1kZXZlbG9wbWVudC1vbmx5",
    "logging.level.root=WARN"
})
@AutoConfigureMockMvc
class ApiValidationTests {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper mapper;

    @Test
    void rejectsMalformedAuthAndEventPayloads() throws Exception {
        mvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"no-es-un-email\",\"password\":\"ClaveSegura2026\"}"))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"corta-" + UUID.randomUUID() + "@ejemplo.com\",\"password\":\"123\"}"))
            .andExpect(status().isBadRequest());

        String adminToken = login("admin@planazo.local", "AdminPlanazo2026!");

        mvc.perform(post("/api/events")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"Cine\"}"))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/api/events")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"type":"Cine","title":"Fecha inválida","venue":"Sala","city":"Madrid",
                     "date":"31/12/2026","time":"20:00","price":10,"image":"cinema",
                     "accent":"#7dd3fc","featured":false}
                    """))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/api/events")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"type":"Cine","title":"Precio negativo","venue":"Sala","city":"Madrid",
                     "date":"2026-12-31","time":"20:00","price":-1,"image":"cinema",
                     "accent":"#7dd3fc","featured":false}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsInvalidCredentialsAndOutOfRangeBookings() throws Exception {
        mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"cliente@planazo.local\",\"password\":\"incorrecta\"}"))
            .andExpect(status().isBadRequest());

        mvc.perform(get("/api/favorites"))
            .andExpect(status().is4xxClientError());

        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer token-invalido"))
            .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/events/999999"))
            .andExpect(status().is4xxClientError());

        String clienteToken = login("cliente@planazo.local", "ClientePlanazo2026!");

        mvc.perform(post("/api/bookings")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventId\":1,\"quantity\":0}"))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/api/bookings")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventId\":1,\"quantity\":11}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void validatesRoleChangesAndPreventsDeletingBookedEvents() throws Exception {
        String adminToken = login("admin@planazo.local", "AdminPlanazo2026!");

        mvc.perform(patch("/api/auth/users/1/role")
                .header("Authorization", "Bearer " + adminToken)
                .param("role", "SUPERADMIN"))
            .andExpect(status().isBadRequest());

        mvc.perform(patch("/api/auth/users/999999/role")
                .header("Authorization", "Bearer " + adminToken)
                .param("role", "GESTOR"))
            .andExpect(status().isNotFound());

        String email = "test-rol-" + UUID.randomUUID() + "@ejemplo.com";
        JsonNode registered = json(mvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"ClaveSegura2026\"}"))
            .andExpect(status().isCreated()).andReturn());
        String clientToken = registered.get("token").asText();
        long clientId = registered.get("user").get("id").asLong();

        JsonNode changed = json(mvc.perform(patch("/api/auth/users/" + clientId + "/role")
                .header("Authorization", "Bearer " + adminToken)
                .param("role", "GESTOR"))
            .andExpect(status().isOk()).andReturn());
        assertEquals("GESTOR", changed.get("user").get("role").asText());

        String eventJson = """
            {"type":"Cine","title":"Evento temporal %s","venue":"Sala temporal","city":"Madrid",
             "date":"2026-12-31","time":"20:00","price":12,"image":"cinema",
             "accent":"#7dd3fc","featured":false}
            """.formatted(UUID.randomUUID());
        JsonNode created = json(mvc.perform(post("/api/events")
                .header("Authorization", "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(eventJson))
            .andExpect(status().isCreated()).andReturn());
        long eventId = created.get("data").get("id").asLong();

        JsonNode booking = json(mvc.perform(post("/api/bookings")
                .header("Authorization", "Bearer " + clientToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventId\":" + eventId + ",\"quantity\":2}"))
            .andExpect(status().isCreated()).andReturn());
        long bookingId = booking.get("data").get("id").asLong();

        mvc.perform(delete("/api/events/" + eventId)
                .header("Authorization", "Bearer " + adminToken))
            .andExpect(status().isConflict());

        mvc.perform(delete("/api/bookings/" + bookingId)
                .header("Authorization", "Bearer " + clientToken))
            .andExpect(status().isNoContent());

        mvc.perform(delete("/api/events/" + eventId)
                .header("Authorization", "Bearer " + adminToken))
            .andExpect(status().isNoContent());
    }

    private String login(String email, String password) throws Exception {
        JsonNode response = json(mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
            .andExpect(status().isOk()).andReturn());
        return response.get("token").asText();
    }

    private JsonNode json(MvcResult result) throws Exception {
        return mapper.readTree(result.getResponse().getContentAsString());
    }
}
